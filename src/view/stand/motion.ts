/**
 * How the stand moves: turning by itself, following the finger, coasting and coming back.
 * Plain numbers, no three.js, so it can be tested on its own.
 */

/** `turn` = all the way round, slower while the front shows; `sway` = left and right of the front. */
export type Autoplay = 'turn' | 'sway' | false;

/** Starting pose, also the pose of the still image. Radians. */
export const HOME = { yaw: -0.42, pitch: 0.17 } as const;
export const FRONT = { yaw: 0, pitch: 0.12 } as const;

const PITCH_MIN = -0.02;
const PITCH_MAX = 0.75;
const RAD_PER_PX = 0.0095;
/** Seconds after which a flick has lost most of its speed. */
const FRICTION = 0.42;
const MAX_SPEED = 11;
const IDLE_BEFORE_AUTOPLAY = 2.2;
const TURN_SPEED = (Math.PI * 2) / 16;
const SWAY = 0.6;
const FULL = Math.PI * 2;

export class Spin {
  yaw: number = HOME.yaw;
  pitch: number = HOME.pitch;
  autoplay: Autoplay = 'turn';

  private speed = 0;
  private dragging = false;
  /** Pitch the finger asks for, before the edges start to resist. */
  private wanted: number = HOME.pitch;
  private samples: { at: number; dx: number }[] = [];
  private idle = IDLE_BEFORE_AUTOPLAY;
  private drive = 0;
  private swayPhase = Math.asin(HOME.yaw / SWAY);
  private goal: { yaw: number; pitch: number } | null = null;
  private pitchSpeed = 0;

  /** `at` in milliseconds, on the clock of `drag`. */
  grab(at: number) {
    this.dragging = true;
    this.goal = null;
    this.speed = 0;
    this.pitchSpeed = 0;
    this.drive = 0;
    // The start counts too: a slow phone may join a whole flick into one move.
    this.samples = [{ at, dx: 0 }];
    this.wanted = this.pitch;
  }

  /** Pixels since the last call; `at` in milliseconds. */
  drag(dx: number, dy: number, at: number) {
    this.yaw += dx * RAD_PER_PX;
    this.wanted += dy * RAD_PER_PX * 0.6;
    this.pitch = resist(this.wanted);
    this.samples.push({ at, dx });
    while (this.samples.length > 2 && at - (this.samples[0]?.at ?? at) > 90) this.samples.shift();
  }

  release(at: number) {
    if (!this.dragging) return;
    this.dragging = false;
    this.idle = 0;
    const first = this.samples[0];
    const last = this.samples.at(-1);
    // A finger that stopped before it was lifted does not throw.
    if (!first || !last || at - last.at > 60 || last.at === first.at) return;
    const px = this.samples.slice(1).reduce((sum, s) => sum + s.dx, 0);
    this.speed = clamp(((px * RAD_PER_PX) / (last.at - first.at)) * 1000, -MAX_SPEED, MAX_SPEED);
  }

  nudge(yaw: number, pitch: number) {
    const from = this.goal ?? { yaw: this.yaw, pitch: this.pitch };
    this.head(from.yaw + yaw, clamp(from.pitch + pitch, PITCH_MIN, PITCH_MAX));
  }

  /** Turns the shorter way until the label looks at the camera. */
  faceFront() {
    this.head(Math.round(this.yaw / FULL) * FULL + FRONT.yaw, FRONT.pitch);
  }

  /** Keeps the autoplay waiting, for example while the phone taps. */
  hold() {
    this.idle = 0;
    this.drive = 0;
  }

  /** The label looks at the camera, or is about to in a moment. */
  get facing(): boolean {
    return !this.dragging && Math.abs(Math.sin(this.yaw / 2)) < 0.05 && Math.abs(this.speed) < 1.2;
  }

  /** On its way to a pose it was asked for. */
  get heading(): boolean {
    return this.goal !== null;
  }

  private head(yaw: number, pitch: number) {
    this.goal = { yaw, pitch };
    this.dragging = false;
    this.drive = 0;
    this.idle = 0;
  }

  /** Moves by `dt` seconds. `false` = nothing left to animate. */
  step(dt: number): boolean {
    if (this.dragging) return true;

    if (this.goal) {
      [this.yaw, this.speed] = settle(this.yaw, this.speed, this.goal.yaw, dt, 9);
      [this.pitch, this.pitchSpeed] = settle(this.pitch, this.pitchSpeed, this.goal.pitch, dt, 9);
      const near = Math.abs(this.yaw - this.goal.yaw) < 0.0008 && Math.abs(this.speed) < 0.004;
      if (near && Math.abs(this.pitch - this.goal.pitch) < 0.0008) {
        this.yaw = this.goal.yaw;
        this.pitch = this.goal.pitch;
        this.speed = 0;
        this.pitchSpeed = 0;
        this.goal = null;
        this.swayPhase = Math.asin(clamp(wrap(this.yaw) / SWAY, -1, 1));
      }
      return true;
    }

    const rest = clamp(this.pitch, PITCH_MIN, PITCH_MAX);
    const outside = Math.abs(this.pitch - rest) > 0.0005;
    if (outside) [this.pitch, this.pitchSpeed] = settle(this.pitch, this.pitchSpeed, rest, dt, 14);
    else this.pitchSpeed = 0;

    const coasting = Math.abs(this.speed) > 0.02;
    if (coasting) {
      this.yaw += this.speed * dt;
      this.speed *= Math.exp(-dt / FRICTION);
      return true;
    }
    this.speed = 0;

    if (!this.autoplay) return outside;
    this.idle += dt;
    if (this.idle < IDLE_BEFORE_AUTOPLAY) return true;
    this.drive = Math.min(1, this.drive + dt / 1.4);
    const ease = this.drive * this.drive * (3 - 2 * this.drive);
    if (this.autoplay === 'turn') {
      this.yaw += TURN_SPEED * (1 - 0.62 * Math.cos(this.yaw)) * ease * dt;
    } else {
      // From wherever the finger left it, back into the arc.
      const off = Math.abs(wrap(this.yaw)) > SWAY + 0.01;
      if (off) {
        this.head(Math.round(this.yaw / FULL) * FULL, clamp(this.pitch, PITCH_MIN, PITCH_MAX));
        this.idle = IDLE_BEFORE_AUTOPLAY;
      } else {
        this.swayPhase += dt * 0.55 * ease;
        this.yaw = Math.round(this.yaw / FULL) * FULL + Math.sin(this.swayPhase) * SWAY;
      }
    }
    return true;
  }
}

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
/** The same angle between -π and π. */
const wrap = (x: number) => x - Math.round(x / FULL) * FULL;

/** Past the limits every further pixel moves less. */
function resist(pitch: number): number {
  const rest = clamp(pitch, PITCH_MIN, PITCH_MAX);
  const over = pitch - rest;
  return rest + (0.16 * over) / (0.16 + Math.abs(over));
}

/** Critically damped spring, exact for any `dt`. */
function settle(value: number, speed: number, goal: number, dt: number, stiffness: number): [number, number] {
  const offset = value - goal;
  const pull = speed + stiffness * offset;
  const fade = Math.exp(-stiffness * dt);
  return [goal + (offset + pull * dt) * fade, (speed - stiffness * pull * dt) * fade];
}
