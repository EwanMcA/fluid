// Each field is one flat array stored column by column: cell (i, j) is at
// index i * height + j.
export type SimulationState = {
  hVelocity: Float32Array;
  nextHVelocity: Float32Array;
  vVelocity: Float32Array;
  nextVVelocity: Float32Array;
  dye: Float32Array;
  nextDye: Float32Array;
  map: Uint8Array;
};

