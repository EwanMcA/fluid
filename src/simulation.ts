import { SimulationState } from "./types";

const GRAVITY = 9.8;
const DELTA_T = 1 / 120;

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
  cellWidth: number;
  cellHeight: number;
  private simulationState: SimulationState;

  constructor(width: number, height: number, velocityIterations: number) {
    const hVelocity: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(0),
    );
    const nextHVelocity: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(0),
    );
    const vVelocity: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(0),
    );
    const nextVVelocity: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(0),
    );


    // for scalar quantities like dye, we just make an array of arrays of floats
    const dye: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(1.0),
    );
    const nextDye: Float32Array[] = Array.from({ length: width }, () =>
      new Float32Array(height).fill(1.0),
    );
    const map: Uint8Array[] = Array.from({ length: width }, () =>
      new Uint8Array(height).fill(1),
    );

    this.width = width;
    this.height = height;
    this.cellWidth = 0.01;
    this.cellHeight = 0.01;
    this.velocityIterations = velocityIterations;

    this.simulationState = {
      dye,
      nextDye,
      hVelocity,
      nextHVelocity,
      vVelocity,
      nextVVelocity,
      map,
    };

    for (let i = 0; i < width; i++) {
      this.simulationState.map[i][0] = 0;
      this.simulationState.map[i][height - 1] = 0;
    }

    for (let j = 0; j < height; j++) {
      this.simulationState.map[0][j] = 0;
      // Let the dye flow out of the right side of the simulation
      //this.simulationState.map[width - 1][j] = 0;
    }

    for (let i = 0; i < width; i++) {
      for (let j = 0; j < height; j++) { 
        const x = i - width / 3;
        const y = j - height / 2;
        if (Math.pow(x, 2) + Math.pow(y, 2) < 200) {
          this.simulationState.map[i][j] = 0;
        }
      }
    } 
    this.addCurrent();
  }

  // Add smoke in a disc around grid cell (x, y). Cells outside the grid or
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
        if (map[i][j] === 1) {
          dye[i][j] = 0;
        }
      }
    }
  }

  public interpolate(
    inputX: number,
    inputY: number,
    offsetX: number, // some fields are offset from the cell boundaries
    offsetY: number,
    getter: (x: number, y: number) => number,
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

    const fieldTopLeft = getter(cell_i, cell_j);
    const fieldTopRight = getter(next_cell_i, cell_j);
    const fieldBottomLeft = getter(cell_i, next_cell_j);
    const fieldBottomRight = getter(next_cell_i, next_cell_j);

    return weights.left * weights.top * fieldTopLeft +
      weights.right * weights.top * fieldTopRight +
      weights.left * weights.bottom * fieldBottomLeft +
      weights.right * weights.bottom * fieldBottomRight;
  }

  public addCurrent() {
    for (let j = 0; j < this.height; j++) {
      this.simulationState.hVelocity[1][j] = 2;
    }
  }

  public addDye() {
    // a stream 3% of the grid tall, centred halfway down
    const thickness = Math.max(1, Math.round(this.height * 0.03));
    const start = Math.floor((this.height - thickness) / 2);
    for (let j = start; j < start + thickness; j++) {
      this.simulationState.dye[1][j] = 0.0;
    }
    //for (let j = Math.floor(2 * this.height/5); j < Math.floor(4 * this.height/3); j++) {
      //this.simulationState.dye[1][j] = 2;
    //}
  }

  public step() {
    //this.applyGravity();
    this.addDye();
    const hVel = this.simulationState.hVelocity;
    const vVel = this.simulationState.vVelocity;
    const map = this.simulationState.map;
    const relaxationFactor = 1.9;

    for (let n = 0; n < this.velocityIterations; n++) {
      for (let i = 1; i < this.width - 1; i++) {
        for (let j = 1; j < this.height - 1; j++) {
          if (map[i][j] === 0) {
            continue;
          }

          const openSides =
            map[i][j + 1] + map[i + 1][j] + map[i][j - 1] + map[i - 1][j];

          if (openSides === 0) {
            continue;
          }

          // calculate fluid divergence
          const divergence =
            hVel[i + 1][j] -
            hVel[i][j] +
            vVel[i][j + 1] -
            vVel[i][j];
          const divergenceFactor = (divergence / openSides) * relaxationFactor;

          // update velocities 
          // into cell
          vVel[i][j] += divergenceFactor * map[i][j - 1];
          hVel[i][j] += divergenceFactor * map[i - 1][j];
          // out of cell
          hVel[i + 1][j] -= divergenceFactor * map[i + 1][j];
          vVel[i][j + 1] -= divergenceFactor * map[i][j + 1];
        }
      }
    }

    // set edge velocities
    for (let i = 0; i < this.width; i++) {
      hVel[i][0] = hVel[i][1];
      hVel[i][this.height - 1] = hVel[i][this.height - 2];
    }
    for (let j = 0; j < this.height; j++) {
      vVel[0][j] = vVel[1][j];
      vVel[this.width - 1][j] = vVel[this.width - 2][j];
    }
    this.advect();
    this.advectDye();
  }

  public applyGravity() {
    const { vVelocity, map } = this.simulationState;
    for (let i = 1; i < this.width - 1; i++) {
      for (let j = 1; j < this.height - 1; j++) {
        // only accelerate faces between two fluid cells
        if (map[i][j] !== 0 && map[i][j - 1] !== 0) {
          vVelocity[i][j] += GRAVITY * DELTA_T;
        }
      }
    }
  }

  public getState() {
    return this.simulationState;
  }

  public resetNextVelocity() {
    for (let i = 0; i < this.width; i++) {
      for (let j = 0; j < this.height; j++) {
        this.simulationState.nextHVelocity[i][j] = this.simulationState.hVelocity[i][j];
        this.simulationState.nextVVelocity[i][j] = this.simulationState.vVelocity[i][j];
      }
    }
  }

  public updateVelocity() {
    for (let i = 0; i < this.width; i++) {
      for (let j = 0; j < this.height; j++) {
        this.simulationState.hVelocity[i][j] = this.simulationState.nextHVelocity[i][j];
        this.simulationState.vVelocity[i][j] = this.simulationState.nextVVelocity[i][j];
      }
    }
  }

  public advect() {
    this.resetNextVelocity();

    for (let i = 1; i < this.width; i++) {
      for (let j = 1; j < this.height; j++) {
        if (this.simulationState.map[i][j] === 0) {
          continue;
        }

        // calculate new horizontal velocity
        if (this.simulationState.map[i - 1][j] !== 0 && j < this.height - 1) {
          const horizontalVelocity = this.simulationState.hVelocity[i][j];

          const verticalVelocity =
            (this.simulationState.vVelocity[i - 1][j] +
              this.simulationState.vVelocity[i][j] +
              this.simulationState.vVelocity[i - 1][j + 1] +
              this.simulationState.vVelocity[i][j + 1]) /
            4;

          const x = this.cellWidth * i - horizontalVelocity * DELTA_T;
          const y =
            this.cellHeight * j +
            this.cellHeight / 2 -
            verticalVelocity * DELTA_T;

          this.simulationState.nextHVelocity[i][j] = this.interpolate(
            x,
            y,
            0,
            this.cellHeight / 2,
            (x: number, y: number) => this.simulationState.hVelocity[x][y],
          );
        }

        // calculate new vertical velocity
        if (this.simulationState.map[i][j - 1] !== 0 && i < this.width - 1) {
          const horizontalVelocity =
            (this.simulationState.hVelocity[i][j - 1] +
              this.simulationState.hVelocity[i + 1][j - 1] +
              this.simulationState.hVelocity[i][j] +
              this.simulationState.hVelocity[i + 1][j]) /
            4;
          const verticalVelocity = this.simulationState.vVelocity[i][j];

          const x =
            this.cellWidth * i +
            this.cellWidth / 2 -
            horizontalVelocity * DELTA_T;
          const y = this.cellHeight * j - verticalVelocity * DELTA_T;

          this.simulationState.nextVVelocity[i][j] = this.interpolate(
            x,
            y,
            this.cellWidth / 2,
            0,
            (x: number, y: number) => this.simulationState.vVelocity[x][y],
          );
        }
      }
    }

    for (let i = 0; i < this.width; i++) {
      for (let j = 0; j < this.height; j++) {
        if (this.simulationState.map[i][j] === 0) {
          this.simulationState.nextHVelocity[i][j] = 0;
          this.simulationState.nextVVelocity[i][j] = 0;
        }
      }
    }
    this.updateVelocity();
  }

  public advectDye() {
    const { dye, nextDye, hVelocity, vVelocity, map } = this.simulationState;

    // advect into a separate buffer: updating dye in place would make cells
    // later in the sweep sample values that were already advected this step
    for (let i = 0; i < this.width; i++) {
      nextDye[i].set(dye[i]);
    }

    for (let i = 0; i < this.width - 1; i++) {
      for (let j = 0; j < this.height - 1; j++) {
        if (map[i][j] === 0) {
          continue;
        }

        const horizontalVelocity = (hVelocity[i][j] + hVelocity[i + 1][j]) / 2;
        const verticalVelocity = (vVelocity[i][j] + vVelocity[i][j + 1]) / 2;

        const x =
          this.cellWidth * i +
          this.cellWidth / 2 -
          horizontalVelocity * DELTA_T;
        const y =
          this.cellHeight * j +
          this.cellHeight / 2 -
          verticalVelocity * DELTA_T;

        // dye is stored at cell centres, so it is offset by half a cell
        nextDye[i][j] = this.interpolate(
          x,
          y,
          this.cellWidth / 2,
          this.cellHeight / 2,
          (x: number, y: number) => dye[x][y],
        );
      }
    }

    this.simulationState.dye = nextDye;
    this.simulationState.nextDye = dye;
  }
}

export default Simulation;
