/** What pins, the camera and the screens stand on: the live map (engine.ts) or the map kept in the app (still.ts). Both put a place on the same pixel. */
import type { LatLng } from '../api/contract';
import type { Arrival, CameraTarget, FitTarget, MapMotion, Padding } from './types';

export interface CameraAt extends LatLng {
  zoom: number;
  /** Both or none: somebody walks with the camera behind the back. Without them it leans as the map does (`lean`) and north is up. */
  pitch?: number;
  bearing?: number;
}

export interface Ground {
  /** Takes the element with the pins: a finger that begins on a pin still moves the map. */
  readonly surface: HTMLElement;
  readonly maxZoom: number;
  motion: MapMotion;
  reducedMotion: boolean;
  center(): LatLng;
  zoom(): number;
  size(): { width: number; height: number };
  /** Pixels from the corner of the map, and how much smaller things that stand there look: far ones are small. */
  project(at: LatLng): { x: number; y: number; scale: number };
  /** The ground under a pixel. */
  unproject(at: { x: number; y: number }): LatLng;
  /** 0: a plan seen from above, 1: a model of the town. */
  setLean(lean: number): void;
  flyTo(at: LatLng, target?: CameraTarget): Promise<Arrival>;
  fit(points: readonly LatLng[], target?: FitTarget): Promise<Arrival>;
  look(view: CameraAt | null): void;
  setPadding(padding: Padding): void;
}
