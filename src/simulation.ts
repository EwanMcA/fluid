import { SHAPES, ShapeName } from "./shapes";
import { Colour, Dye, SimulationState } from "./types";

const GRAVITY = 9.8;
const DELTA_T = 1 / 120;
const RELAXATION_FACTOR = 1.9;

// Smoke streams entering from the left, listed top to bottom. They are centred
// on the middle of the grid; sizes are fractions of the grid's height.
const STREAM_COLOURS: Colour[] = [
  [0.7, 0.28, 0.3], // red
  [0.78, 0.5, 0.27], // orange
  [0.76, 0.66, 0.3], // yellow
  [0.33, 0.55, 0.38], // green
  [0.3, 0.56, 0.64], // cyan
  [0.3, 0.38, 0.64], // blue
  [0.5, 0.33, 0.58], // purple
];
const STREAM_THICKNESS = 0.03;
const STREAM_SPACING = 0.07; // centre to centre

const createDye = (size: number): Dye => [
  new Float32Array(size).fill(1.0),
  new Float32Array(size).fill(1.0),
  new Float32Array(size).fill(1.0),
];

type InterpolationWeights = {
  left: number;
  right: number;
  bottom: number;
  top: number;
};

function getInterpolationWeights(
  distanceFromLeft: number,
  distanceFromTop: number,
  width: number,
  height: number,
): InterpolationWeights {
  const right = distanceFromLeft / width;
  const left = 1 - right;
  const bottom = distanceFromTop / height;
  const top = 1 - bottom;

  return { left, right, bottom, top };
}

class Simulation {
  width: number;
  height: number;
  velocityIterations: number;
  private shape: ShapeName;
  cellWidth: number;
  cellHeight: number;
  private simulationState: SimulationState;
  // relaxation factor / number of open sides for each cell, or 0 for cells the
  // projection skips. Computed once because the map never changes.
  private projectionScale: Float64Array;

  constructor(
    width: number,
    height: number,
    velocityIterations: number,
    shape: ShapeName,
  ) {
    const size = width * height;
    const map = new Uint8Array(size).fill(1);

    this.width = width;
    this.height = height;
    this.cellWidth = 0.01;
    this.cellHeight = 0.01;
    this.velocityIterations = velocityIterations;
    this.shape = shape;

    this.simulationState = {
      dye: createDye(size),
      nextDye: createDye(size),
      hVelocity: new Float32Array(size),
      nextHVelocity: new Float32Array(size),
      vVelocity: new Float32Array(size),
      nextVVelocity: new Float32Array(size),
      map,
    };

    for (let i = 0; i < width; i++) {
      map[i * height] = 0;
      map[i * height + height - 1] = 0;
    }

    for (let j = 0; j < height; j++) {
      map[j] = 0;
      // Let the dye flow out of the right side of the simulation
      //map[(width - 1) * height + j] = 0;
    }

    for (let i = 0; i < width; i++) {
      for (let j = 0; j < height; j++) {
        if (this.isObstacle(i, j)) {
          map[i * height + j] = 0;
        }
      }
    }
    this.projectionScale = this.buildProjectionScale();
    this.addCurrent();
  }

  // Whether the obstacle covers a point, in grid cells. Whole numbers are the
  // centres of cells.
  public isObstacle(x: number, y: number): boolean {
    return SHAPES[this.shape].isSolid(x - this.width / 3, y - this.height / 2);
  }

  private buildProjectionScale(): Float64Array {
    const { width, height } = this;
    const { map } = this.simulationState;
    const scale = new Float64Array(width * height);
    for (let i = 1; i < width - 1; i++) {
      for (let j = 1; j < height - 1; j++) {
        const cell = i * height + j;
        const openSides =
          map[cell + 1] + map[cell + height] + map[cell - 1] + map[cell - height];
        if (map[cell] !== 0 && openSides !== 0) {
          scale[cell] = RELAXATION_FACTOR / openSides;
        }
      }
    }
    return scale;
  }

  // Add black smoke in a disc around grid cell (x, y). Cells outside the grid or
  // inside solids are ignored.
  public addSmoke(x: number, y: number, radius = 5) {
    const { dye, map } = this.simulationState;
    const centreI = Math.floor(x);
    const centreJ = Math.floor(y);
    for (let di = -radius; di <= radius; di++) {
      for (let dj = -radius; dj <= radius; dj++) {
        if (di * di + dj * dj > radius * radius) continue;
        const i = centreI + di;
        const j = centreJ + dj;
        if (i < 0 || i >= this.width || j < 0 || j >= this.height) continue;
        const cell = i * this.height + j;
        if (map[cell] === 1) {
          for (const channel of dye) channel[cell] = 0;
        }
      }
    }
  }

  public interpolate(
    inputX: number,
    inputY: number,
    offsetX: number, // some fields are offset from the cell boundaries
    offsetY: number,
    field: Float32Array,
  ): number {
    const clampedX = Math.max(this.cellWidth, Math.min(inputX, (this.width - 1) * this.cellWidth));
    const clampedY = Math.max(
      this.cellHeight,
      Math.min(inputY, (this.height - 1) * this.cellHeight),
    );

    const cell_i = Math.floor((clampedX - offsetX) / this.cellWidth);
    const next_cell_i = Math.min(cell_i + 1, this.width - 1);
    const cell_j = Math.floor((clampedY - offsetY) / this.cellHeight);
    const next_cell_j = Math.min(cell_j + 1, this.height - 1);

    // distances must be measured from the sample point of cell_i/cell_j,
    // which is shifted by the field's offset; otherwise the weights fall
    // outside [0, 1] and we extrapolate instead of interpolating
    const weights = getInterpolationWeights(
      clampedX - offsetX - cell_i * this.cellWidth,
      clampedY - offsetY - cell_j * this.cellHeight,
      this.cellWidth,
      this.cellHeight,
    );

    const fieldTopLeft = field[cell_i * this.height + cell_j];
    const fieldTopRight = field[next_cell_i * this.height + cell_j];
    const fieldBottomLeft = field[cell_i * this.height + next_cell_j];
    const fieldBottomRight = field[next_cell_i * this.height + next_cell_j];

    return weights.left * weights.top * fieldTopLeft +
      weights.right * weights.top * fieldTopRight +
      weights.left * weights.bottom * fieldBottomLeft +
      weights.right * weights.bottom * fieldBottomRight;
  }

  public addCurrent() {
    for (let j = 0; j < this.height; j++) {
      this.simulationState.hVelocity[this.height + j] = 2;
    }
  }

  public addDye() {
    const { height } = this;
    const { dye, map } = this.simulationState;
    const thickness = Math.max(1, Math.round(height * STREAM_THICKNESS));

    STREAM_COLOURS.forEach((colour, n) => {
      const offset = (n - (STREAM_COLOURS.length - 1) / 2) * STREAM_SPACING;
      const start = Math.round(height * (0.5 + offset) - thickness / 2);
      for (let j = start; j < start + thickness; j++) {
        if (j < 0 || j >= height || map[height + j] === 0) continue;
        for (let c = 0; c < dye.length; c++) {
          // Also colour the wall behind the inlet: advection samples it, and
          // would otherwise dilute the stream with white.
          dye[c][j] = colour[c];
          dye[c][height + j] = colour[c];
        }
      }
    });
  }

  public step() {
    //this.applyGravity();
    this.addDye();
    this.project();
    this.setEdgeVelocities();
    this.advect();
    this.advectDye();
  }

  // Push the velocities towards zero divergence, so that as much fluid leaves
  // each cell as enters it.
  private project() {
    const { height, projectionScale } = this;
    const { hVelocity, vVelocity, map } = this.simulationState;

    for (let n = 0; n < this.velocityIterations; n++) {
      for (let i = 1; i < this.width - 1; i++) {
        const lastCell = i * height + height - 1;
        for (let cell = i * height + 1; cell < lastCell; cell++) {
          const scale = projectionScale[cell];
          if (scale === 0) {
            continue;
          }

          const left = cell - height;
          const right = cell + height;
          const above = cell - 1;
          const below = cell + 1;

          const divergence =
            hVelocity[right] -
            hVelocity[cell] +
            vVelocity[below] -
            vVelocity[cell];
          const correction = divergence * scale;

          // into cell
          vVelocity[cell] += correction * map[above];
          hVelocity[cell] += correction * map[left];
          // out of cell
          hVelocity[right] -= correction * map[right];
          vVelocity[below] -= correction * map[below];
        }
      }
    }
  }

  // Copy velocities from the neighbouring cells onto the edges of the grid.
  private setEdgeVelocities() {
    const { width, height } = this;
    const { hVelocity, vVelocity } = this.simulationState;
    for (let i = 0; i < width; i++) {
      const column = i * height;
      hVelocity[column] = hVelocity[column + 1];
      hVelocity[column + height - 1] = hVelocity[column + height - 2];
    }
    const lastColumn = (width - 1) * height;
    for (let j = 0; j < height; j++) {
      vVelocity[j] = vVelocity[height + j];
      vVelocity[lastColumn + j] = vVelocity[lastColumn - height + j];
    }
  }

  public applyGravity() {
    const { vVelocity, map } = this.simulationState;
    for (let i = 1; i < this.width - 1; i++) {
      for (let j = 1; j < this.height - 1; j++) {
        // only accelerate faces between two fluid cells
        const cell = i * this.height + j;
        if (map[cell] !== 0 && map[cell - 1] !== 0) {
          vVelocity[cell] += GRAVITY * DELTA_T;
        }
      }
    }
  }

  public getState() {
    return this.simulationState;
  }

  public resetNextVelocity() {
    const state = this.simulationState;
    state.nextHVelocity.set(state.hVelocity);
    state.nextVVelocity.set(state.vVelocity);
  }

  public updateVelocity() {
    const state = this.simulationState;
    state.hVelocity.set(state.nextHVelocity);
    state.vVelocity.set(state.nextVVelocity);
  }

  public advect() {
    this.resetNextVelocity();
    const { height } = this;
    const { hVelocity, nextHVelocity, vVelocity, nextVVelocity, map } =
      this.simulationState;

    for (let i = 1; i < this.width; i++) {
      for (let j = 1; j < this.height; j++) {
        const cell = i * height + j;
        if (map[cell] === 0) {
          continue;
        }

        // calculate new horizontal velocity
        if (map[cell - height] !== 0 && j < this.height - 1) {
          const horizontalVelocity = hVelocity[cell];

          const verticalVelocity =
            (vVelocity[cell - height] +
              vVelocity[cell] +
              vVelocity[cell - height + 1] +
              vVelocity[cell + 1]) /
            4;

          const x = this.cellWidth * i - horizontalVelocity * DELTA_T;
          const y =
            this.cellHeight * j +
            this.cellHeight / 2 -
            verticalVelocity * DELTA_T;

          nextHVelocity[cell] = this.interpolate(
            x,
            y,
            0,
            this.cellHeight / 2,
            hVelocity,
          );
        }

        // calculate new vertical velocity
        if (map[cell - 1] !== 0 && i < this.width - 1) {
          const horizontalVelocity =
            (hVelocity[cell - 1] +
              hVelocity[cell + height - 1] +
              hVelocity[cell] +
              hVelocity[cell + height]) /
            4;
          const verticalVelocity = vVelocity[cell];

          const x =
            this.cellWidth * i +
            this.cellWidth / 2 -
            horizontalVelocity * DELTA_T;
          const y = this.cellHeight * j - verticalVelocity * DELTA_T;

          nextVVelocity[cell] = this.interpolate(
            x,
            y,
            this.cellWidth / 2,
            0,
            vVelocity,
          );
        }
      }
    }

    for (let cell = 0; cell < map.length; cell++) {
      if (map[cell] === 0) {
        nextHVelocity[cell] = 0;
        nextVVelocity[cell] = 0;
      }
    }
    this.updateVelocity();
  }

  public advectDye() {
    const { height } = this;
    const { dye, nextDye, hVelocity, vVelocity, map } = this.simulationState;

    // advect into a separate buffer: updating dye in place would make cells
    // later in the sweep sample values that were already advected this step
    dye.forEach((channel, c) => nextDye[c].set(channel));

    for (let i = 0; i < this.width - 1; i++) {
      for (let j = 0; j < this.height - 1; j++) {
        const cell = i * height + j;
        if (map[cell] === 0) {
          continue;
        }

        const horizontalVelocity = (hVelocity[cell] + hVelocity[cell + height]) / 2;
        const verticalVelocity = (vVelocity[cell] + vVelocity[cell + 1]) / 2;

        const x =
          this.cellWidth * i +
          this.cellWidth / 2 -
          horizontalVelocity * DELTA_T;
        const y =
          this.cellHeight * j +
          this.cellHeight / 2 -
          verticalVelocity * DELTA_T;

        // dye is stored at cell centres, so it is offset by half a cell
        for (let c = 0; c < dye.length; c++) {
          nextDye[c][cell] = this.interpolate(
            x,
            y,
            this.cellWidth / 2,
            this.cellHeight / 2,
            dye[c],
          );
        }
      }
    }

    this.simulationState.dye = nextDye;
    this.simulationState.nextDye = dye;
  }
}

export default Simulation;
