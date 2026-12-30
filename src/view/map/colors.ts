/** Everything the map paints. Neutral on purpose: the look of the app comes in through props. */
export interface MapColors {
  land: string;
  water: string;
  park: string;
  building: string;
  /** Motorways and main roads, then ordinary streets, then paths and squares for walking. */
  roadMain: string;
  roadStreet: string;
  roadPath: string;
  /** The thin edge of roads. */
  roadEdge: string;
  rail: string;
  /** Names of districts, of streets, of water, and the halo behind them. */
  labelDistrict: string;
  labelStreet: string;
  labelWater: string;
  labelHalo: string;
  /** The cloud and its thinner, lit part. */
  fog: string;
  fogLight: string;
  /** The ring that runs ahead of the reveal. */
  reveal: string;
  route: string;
  routeEdge: string;
}

export const NEUTRAL_LIGHT: MapColors = {
  land: '#eeeeec',
  water: '#c3d3dc',
  park: '#dbe4d5',
  building: '#e2e2df',
  roadMain: '#ffffff',
  roadStreet: '#fbfbfa',
  roadPath: '#f6f6f3',
  roadEdge: '#d8d8d4',
  rail: '#cfcfca',
  labelDistrict: '#3a3a38',
  labelStreet: '#6b6b67',
  labelWater: '#5d7b8a',
  labelHalo: '#f4f4f2',
  fog: '#c4c7cb',
  fogLight: '#e4e6e8',
  reveal: '#ffffff',
  route: '#2b2b2a',
  routeEdge: '#ffffff',
};

export const NEUTRAL_DARK: MapColors = {
  land: '#1b1c1e',
  water: '#101a22',
  park: '#1d2620',
  building: '#242628',
  roadMain: '#3f4246',
  roadStreet: '#303337',
  roadPath: '#292b2e',
  roadEdge: '#16171a',
  rail: '#2d3033',
  labelDistrict: '#e2e2df',
  labelStreet: '#a2a4a6',
  labelWater: '#6f8a99',
  labelHalo: '#151618',
  fog: '#2d3239',
  fogLight: '#474e57',
  reveal: '#dfe6ee',
  route: '#f2f2f0',
  routeEdge: '#151618',
};
