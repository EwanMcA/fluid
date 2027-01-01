// Each field is one flat array stored column by column: cell (i, j) is at
// index i * height + j.
export type Colour = [red: number, green: number, blue: number];

// One field per colour channel, each from 0 to 1. Clear air is white (all 1).
export type Dye = [red: Float32Array, green: Float32Array, blue: Float32Array];

export type SimulationState = {
  hVelocity: Float32Array;
  nextHVelocity: Float32Array;
  vVelocity: Float32Array;
  nextVVelocity: Float32Array;
  dye: Dye;
  nextDye: Dye;
  map: Uint8Array;
};

