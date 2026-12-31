"""Two short films for the stories of the demo, made of its own photographs (src/view/assets/photos): the camera moves over them, cut to a beat.

    python3 tools/filmy.py            writes assets/foto/film/*.mp4, H.264 in an mp4, 720 x 1280, no place and no date inside

Needs Pillow, numpy and ffmpeg. A film replaced by another one gets a new name (src/view/config/foto.ts).
"""
import math, subprocess, sys, tempfile, wave
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PHOTOS, OUT = ROOT / 'src/view/assets/photos', ROOT / 'assets/foto/film'
W, H, FPS, RATE = 720, 1280, 30, 44100
ease = lambda x: x * x * (3 - 2 * x)
mix = lambda a, b, x: a + (b - a) * x


def opened(name):
    """With its edges repeated outwards, so a turned camera never looks past the picture."""
    image = np.asarray(Image.open(PHOTOS / f'{name}.webp').convert('RGB'))
    h, w, _ = image.shape
    return Image.fromarray(np.pad(image, ((h // 2, h // 2), (w // 2, w // 2), (0, 0)), 'reflect')), w, h


def look(photo, x, y, zoom, turn=0.0, light=1.0):
    """`x`, `y`: the middle of the frame on the photograph, 0-1. `zoom` 1 = the photograph fills the frame as in the app."""
    image, w, h = photo
    k = 1 / (max(W / w, H / h) * zoom)
    c, s = math.cos(turn) * k, math.sin(turn) * k
    cx, cy = w // 2 + x * w, h // 2 + y * h
    frame = image.transform((W, H), Image.Transform.AFFINE, (c, -s, cx - c * W / 2 + s * H / 2, s, c, cy - s * W / 2 - c * H / 2), Image.Resampling.BICUBIC)
    return frame if light == 1 else Image.fromarray(np.clip(np.asarray(frame, np.float32) * light, 0, 255).astype(np.uint8))


def save(name, seconds, draw, sound=None):
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        heard = []
        if sound is not None:
            track = f'{folder}/sound.wav'
            with wave.open(track, 'wb') as out:
                out.setparams((1, 2, RATE, 0, 'NONE', ''))
                out.writeframes((np.clip(sound, -1, 1) * 32000).astype('<i2').tobytes())
            heard = ['-i', track]
        work = subprocess.Popen(
            ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', *heard,
             '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'main', '-crf', '29', '-g', str(FPS), '-pix_fmt', 'yuv420p', *(['-c:a', 'aac', '-b:a', '80k', '-shortest'] if heard else []),
             '-map_metadata', '-1', '-movflags', '+faststart', str(OUT / f'{name}.mp4')], stdin=subprocess.PIPE)
        for i in range(round(seconds * FPS)):
            work.stdin.write(draw(i / FPS).tobytes())
        work.stdin.close()
        if work.wait():
            raise SystemExit(f'{name}: ffmpeg')
    print(f'{name}.mp4', (OUT / f'{name}.mp4').stat().st_size)


def coffee():
    """The cup turns under the camera, the cake comes for a moment, the cup again from close by."""
    cup, cake = opened('kawiarnia-2'), opened('oferta-ciasto')

    def draw(t):
        if t < 2.8:
            x = ease(t / 2.8)
            return look(cup, .5, .5, mix(1, 1.5, x), mix(0, -.95, x))
        if t < 5:
            x = (t - 2.8) / 2.2
            return look(cake, mix(.44, .54, x), mix(.5, .57, x), mix(1.1, 1.45, ease(x)), .012 * math.sin(t * 2))
        x = ease((t - 5) / 2.5)
        return look(cup, mix(.44, .5, x), mix(.44, .5, x), mix(2.5, 1.12, x), mix(-1.5, 0, x))

    save('kubek-1', 7.5, draw)


BEAT = .5


def stage():
    """A sound check: a kick, a brush and a bass, and the lights that follow them."""
    seconds = 8
    n = seconds * RATE
    time = np.arange(n) / RATE
    noise = np.random.default_rng(7).normal(size=n)
    noise = np.diff(noise, prepend=0)
    sound = np.zeros(n)

    def hit(at, body):
        start = int(at * RATE)
        body = body[:n - start]
        sound[start:start + len(body)] += body

    for beat in range(int(seconds / BEAT)):
        at = beat * BEAT
        t = time[:RATE // 2]
        if beat % 4 in (0, 2):
            hit(at, .55 * np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 34)))) * np.exp(-t * 11))
        hit(at, .07 * noise[:len(t)] * np.exp(-t * (16 if beat % 2 else 30)))
        hit(at + BEAT * .66, .035 * noise[4000:4000 + len(t)] * np.exp(-t * 42))
        note = [98, 123.47, 146.83, 164.81, 174.61, 164.81, 146.83, 123.47][beat % 8]
        hit(at, .3 * (np.sin(2 * np.pi * note * t) + .4 * np.sin(4 * np.pi * note * t) * np.exp(-t * 9)) * np.exp(-t * 5.5) * np.minimum(1, t * 220))
    sound *= np.minimum(1, (seconds - time) / .4)

    mic, band = opened('scena-1'), opened('scena-2')
    glow = lambda t: 1 + .2 * math.exp(-(t % (2 * BEAT)) * 5)

    def draw(t):
        if t < 3:
            x = ease(t / 3)
            return look(mic, mix(.5, .58, x), mix(.5, .44, x), mix(1, 1.32, x), .02 * math.sin(t * 1.7), 1 if t < .04 else glow(t))
        if t < 6:
            x = ease((t - 3) / 3)
            return look(band, mix(.3, .72, x), mix(.56, .52, x), mix(1.5, 1.28, x), .012 * math.sin(t * 2.1), .98 + .5 * (glow(t) - 1))
        x = ease((t - 6) / 2)
        return look(mic, mix(.66, .54, x), mix(.36, .48, x), mix(2.4, 1.06, x), mix(.22, 0, x), glow(t))

    save('proba-1', seconds, draw, sound)


for make in (coffee, stage):
    if not sys.argv[1:] or make.__name__ in sys.argv[1:]:
        make()
