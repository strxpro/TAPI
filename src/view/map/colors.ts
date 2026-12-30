/** Everything the map paints on its canvas. Pins and labels are HTML: custom properties in map.css. */
export interface MapColors {
  land: string;
  water: string;
  park: string;
  building: string;
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. The same as `land` = no edge. */
  roadEdge: string;
  rail: string;
  /** Names of districts, of streets, of water, and what lies behind the names of streets. */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  /** One flat block over everything that is still to be found. */
  fog: string;
  route: string;
  routeEdge: string;
}

/**
 * The guest's world from docs/DESIGN.md: streets are the page showing between blocks (`#FFFFFF`,
 * `#0C0D0F`), blocks are its block (`#E6E9ED`, `#24262B`), letters are its letters. The rest are
 * steps between those two.
 */
export const GUEST_LIGHT: MapColors = {
  land: '#e6e9ed',
  water: '#c3cbd6',
  park: '#dae3dc',
  building: '#dde1e6',
  roadMain: '#ffffff',
  roadStreet: '#ffffff',
  roadPath: '#f3f5f7',
  roadEdge: '#e6e9ed',
  rail: '#d0d5db',
  labelDistrict: '#111214',
  labelStreet: '#4b4f57',
  labelWater: '#4b5563',
  labelHalo: '#ffffff',
  fog: '#c9ced6',
  route: '#111214',
  routeEdge: '#ffffff',
};

export const GUEST_DARK: MapColors = {
  land: '#2e3138',
  water: '#1b2430',
  park: '#29342f',
  building: '#363a42',
  roadMain: '#0c0d0f',
  roadStreet: '#0c0d0f',
  roadPath: '#212329',
  roadEdge: '#2e3138',
  rail: '#1d1f24',
  labelDistrict: '#f4f5f7',
  labelStreet: '#b9bdc6',
  labelWater: '#93a1b5',
  labelHalo: '#0c0d0f',
  fog: '#17181c',
  route: '#f4f5f7',
  routeEdge: '#0c0d0f',
};
