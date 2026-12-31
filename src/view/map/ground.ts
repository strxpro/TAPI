/** What pins, the camera and the screens stand on: the live map (engine.ts) or the map kept in the app (still.ts). Both put a place on the same pixel. */
import type { LatLng } from '../api/contract';
import type { Arrival, CameraTarget, FitTarget, MapMotion, Padding } from './types';

export interface CameraAt extends LatLng {
  zoom: number;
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
  /** Pixels from the corner of the map. */
  project(at: LatLng): { x: number; y: number };
  flyTo(at: LatLng, target?: CameraTarget): Promise<Arrival>;
  fit(points: readonly LatLng[], target?: FitTarget): Promise<Arrival>;
  look(view: CameraAt | null): void;
  setPadding(padding: Padding): void;
}
