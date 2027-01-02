import Simulation from "./simulation";
import { Colour, SimulationState } from "./types";

// Canvas pixels per simulation cell, the same both ways so that shapes keep
// their proportions.
const CELL_SIZE = 5;

// The outermost cells are walls and the outflow edge, so they are not shown.
const MARGIN = 1;

const OBSTACLE_COLOUR = "#334155";
// samples per pixel, each way, used to smooth the obstacle's outline
const OBSTACLE_SAMPLES = 3;

// Graph paper behind the smoke. Spacings are in canvas pixels.
const PAPER_COLOUR = "#f8fafc";
const MINOR_LINE_COLOUR = "#e7ecf3";
const MAJOR_LINE_COLOUR = "#cdd6e2";
const MINOR_SPACING = 20;
const MAJOR_SPACING = 100;

// Ways to colour the smoke: by the stream it came from, or by how fast it moves.
export const COLOUR_MODES = {
  streams: { label: "Streams" },
  speed: { label: "Speed" },
} satisfies Record<string, { label: string }>;

export type ColourMode = keyof typeof COLOUR_MODES;
export const COLOUR_MODE_NAMES = Object.keys(COLOUR_MODES) as ColourMode[];
export const DEFAULT_COLOUR_MODE: ColourMode = "speed";

// Smoke colours from still to fastest; speeds in between are blended. Air enters
// at speed 2 and reaches about 3 as it squeezes past a shape.
const SPEED_COLOURS: { speed: number; colour: Colour }[] = [
  { speed: 0, colour: [0.22, 0.27, 0.62] }, // blue
  { speed: 1.2, colour: [0.2, 0.6, 0.68] }, // teal
  { speed: 2.3, colour: [0.93, 0.76, 0.33] }, // yellow
  { speed: 3, colour: [0.78, 0.2, 0.2] }, // red
];
const MAX_SPEED = SPEED_COLOURS[SPEED_COLOURS.length - 1].speed;
const SPEED_STEPS = 256;

// The speed colours as a CSS gradient, slowest on the left, for the legend.
export const SPEED_GRADIENT = `linear-gradient(to right, ${SPEED_COLOURS.map(
  ({ speed, colour }) =>
    `rgb(${colour.map((c) => Math.round(c * 255)).join(" ")}) ${(speed / MAX_SPEED) * 100}%`,
).join(", ")})`;

// The darkest channel of undiluted stream smoke is about this bright.
const FULL_SMOKE_BRIGHTNESS = 0.3;

// The size of the canvas needed to show a simulation grid.
export const canvasSize = (gridWidth: number, gridHeight: number) => ({
  width: (gridWidth - 2 * MARGIN) * CELL_SIZE,
  height: (gridHeight - 2 * MARGIN) * CELL_SIZE,
});

// Converts a position on the canvas, as fractions of its width and height, to
// grid cells.
export const toGrid = (
  { width, height }: Simulation,
  fractionX: number,
  fractionY: number,
) => ({
  x: MARGIN + fractionX * (width - 2 * MARGIN),
  y: MARGIN + fractionY * (height - 2 * MARGIN),
});

const createLayer = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
};

const drawPaper = (width: number, height: number) => {
  const ctx = createLayer(width, height);
  ctx.fillStyle = PAPER_COLOUR;
  ctx.fillRect(0, 0, width, height);

  const drawLines = (spacing: number, colour: string) => {
    ctx.fillStyle = colour;
    for (let x = spacing; x < width; x += spacing)
      ctx.fillRect(x, 0, 1, height);
    for (let y = spacing; y < height; y += spacing)
      ctx.fillRect(0, y, width, 1);
  };
  drawLines(MINOR_SPACING, MINOR_LINE_COLOUR);
  drawLines(MAJOR_SPACING, MAJOR_LINE_COLOUR);
  return ctx.canvas;
};

// The nearest column or row that is shown, given the grid's width or height.
const clampToShown = (n: number, size: number) =>
  Math.min(Math.max(n, MARGIN), size - MARGIN - 1);

// Draws the obstacle from its exact outline rather than from the grid cells it
// fills, with each pixel's opacity set by how much of it is covered.
const drawObstacle = (
  simulation: Simulation,
  width: number,
  height: number,
) => {
  const ctx = createLayer(width, height);
  ctx.fillStyle = OBSTACLE_COLOUR;

  const { width: gridWidth, height: gridHeight } = simulation;
  const { map } = simulation.getState();

  // how many of the cells in the 3 x 3 block around a cell are solid; the
  // hidden outermost cells are always solid, so the nearest shown cell stands in
  const countSolid = (i: number, j: number) => {
    let solid = 0;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const column = clampToShown(i + di, gridWidth);
        const row = clampToShown(j + dj, gridHeight);
        if (map[column * gridHeight + row] === 0) solid++;
      }
    }
    return solid;
  };

  // whether all four corners of a cell are solid; they may not be where there is
  // a gap thinner than a cell, such as where a wheel meets the road
  const hasSolidCorners = (i: number, j: number) =>
    [-0.5, 0.5].every((di) =>
      [-0.5, 0.5].every((dj) => simulation.isObstacle(i + di, j + dj)),
    );

  // the share of a pixel that the obstacle covers, from 0 to 1
  const coverage = (pixelX: number, pixelY: number) => {
    let covered = 0;
    for (let a = 0; a < OBSTACLE_SAMPLES; a++) {
      for (let b = 0; b < OBSTACLE_SAMPLES; b++) {
        // whole numbers are the centres of cells, hence the half
        const x = (pixelX + (a + 0.5) / OBSTACLE_SAMPLES) / CELL_SIZE - 0.5;
        const y = (pixelY + (b + 0.5) / OBSTACLE_SAMPLES) / CELL_SIZE - 0.5;
        if (simulation.isObstacle(x + MARGIN, y + MARGIN)) covered++;
      }
    }
    return covered / OBSTACLE_SAMPLES ** 2;
  };

  for (let i = MARGIN; i < gridWidth - MARGIN; i++) {
    for (let j = MARGIN; j < gridHeight - MARGIN; j++) {
      const solid = countSolid(i, j);
      if (solid === 0) continue;

      const left = (i - MARGIN) * CELL_SIZE;
      const top = (j - MARGIN) * CELL_SIZE;
      // the outline passes within a cell of the solid cells' edge, so only
      // sample there; sampling every pixel is slow for large obstacles
      if (solid === 9 && hasSolidCorners(i, j)) {
        ctx.globalAlpha = 1;
        ctx.fillRect(left, top, CELL_SIZE, CELL_SIZE);
        continue;
      }
      for (let pixelX = left; pixelX < left + CELL_SIZE; pixelX++) {
        for (let pixelY = top; pixelY < top + CELL_SIZE; pixelY++) {
          const alpha = coverage(pixelX, pixelY);
          if (alpha === 0) continue;
          ctx.globalAlpha = alpha;
          ctx.fillRect(pixelX, pixelY, 1, 1);
        }
      }
    }
  }
  return ctx.canvas;
};

// Lists the speed colours in small steps, as red, green, blue, red, and so on.
// Looking colours up here is quicker than blending them for every cell.
const createSpeedTable = () => {
  const table = new Float32Array(SPEED_STEPS * 3);
  for (let step = 0; step < SPEED_STEPS; step++) {
    const speed = (step / (SPEED_STEPS - 1)) * MAX_SPEED;
    // the first colour at or above this speed, and the one below it
    const upper = Math.max(
      SPEED_COLOURS.findIndex((stop) => stop.speed >= speed),
      1,
    );
    const from = SPEED_COLOURS[upper - 1];
    const to = SPEED_COLOURS[upper];
    const blend = (speed - from.speed) / (to.speed - from.speed);
    for (let c = 0; c < 3; c++) {
      table[step * 3 + c] = from.colour[c] * (1 - blend) + to.colour[c] * blend;
    }
  }
  return table;
};

// Solid cells hold no smoke. Pairs each one that touches the fluid with its
// fluid neighbours, whose colour it borrows when drawn; otherwise smoothing
// would leave a pale outline around the obstacle.
const findSolidEdges = ({ width, height }: Simulation, map: Uint8Array) => {
  const edges: { cell: number; neighbours: number[] }[] = [];
  for (let i = 1; i < width - 1; i++) {
    for (let j = 1; j < height - 1; j++) {
      const cell = i * height + j;
      if (map[cell] !== 0) continue;
      const neighbours: number[] = [];
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const neighbour = cell + di * height + dj;
          if (map[neighbour] !== 0) neighbours.push(neighbour);
        }
      }
      if (neighbours.length > 0) edges.push({ cell, neighbours });
    }
  }
  return edges;
};

// Returns a function that draws the simulation's current state to ctx. The
// parts that never change are drawn once, up front.
export const createRenderer = (
  ctx: CanvasRenderingContext2D,
  simulation: Simulation,
) => {
  const { width: gridWidth, height: gridHeight } = simulation;
  const { width, height } = ctx.canvas;
  const paper = drawPaper(width, height);
  const obstacle = drawObstacle(simulation, width, height);
  const solidEdges = findSolidEdges(simulation, simulation.getState().map);

  // one pixel per cell, smoothly enlarged when copied to the main canvas
  const smoke = createLayer(gridWidth, gridHeight);
  const smokeImage = smoke.createImageData(gridWidth, gridHeight);
  smokeImage.data.fill(255);

  const speedTable = createSpeedTable();

  const pixelOf = (cell: number) =>
    (Math.floor(cell / gridHeight) + (cell % gridHeight) * gridWidth) * 4;

  const colourByStream = ({ dye }: SimulationState) => {
    const { data } = smokeImage;
    dye.forEach((channel, c) => {
      for (let i = 0; i < gridWidth; i++) {
        for (let j = 0; j < gridHeight; j++) {
          data[(i + j * gridWidth) * 4 + c] = channel[i * gridHeight + j] * 255;
        }
      }
    });
  };

  const colourBySpeed = ({ dye, hVelocity, vVelocity }: SimulationState) => {
    const { data } = smokeImage;
    const [red, green, blue] = dye;

    // The hidden outermost cells copy the nearest shown cell, because
    // smoothing blends them into the edge of the picture.
    for (let i = 0; i < gridWidth; i++) {
      const column = clampToShown(i, gridWidth) * gridHeight;
      for (let j = 0; j < gridHeight; j++) {
        const cell = column + clampToShown(j, gridHeight);
        // velocities are stored on cell edges, so average opposite edges
        const speed = Math.hypot(
          (hVelocity[cell] + hVelocity[cell + gridHeight]) / 2,
          (vVelocity[cell] + vVelocity[cell + 1]) / 2,
        );
        const step = Math.round(
          Math.min(speed / MAX_SPEED, 1) * (SPEED_STEPS - 1),
        );
        // amount of smoke, from 0 to 1, judged by how dark the dye is
        const darkest = Math.min(red[cell], green[cell], blue[cell]);
        const amount = Math.min((1 - darkest) / (1 - FULL_SMOKE_BRIGHTNESS), 1);

        const pixel = (i + j * gridWidth) * 4;
        for (let c = 0; c < 3; c++) {
          const colour = speedTable[step * 3 + c];
          data[pixel + c] = (1 - amount * (1 - colour)) * 255;
        }
      }
    }
  };

  const fillSolidEdges = () => {
    const { data } = smokeImage;
    for (const { cell, neighbours } of solidEdges) {
      for (let c = 0; c < 3; c++) {
        let total = 0;
        for (const neighbour of neighbours) {
          total += data[pixelOf(neighbour) + c];
        }
        data[pixelOf(cell) + c] = total / neighbours.length;
      }
    }
  };

  const updateSmoke = (colourMode: ColourMode) => {
    const state = simulation.getState();
    if (colourMode === "speed") colourBySpeed(state);
    else colourByStream(state);
    fillSolidEdges();
    smoke.putImageData(smokeImage, 0, 0);
  };

  return (colourMode: ColourMode) => {
    updateSmoke(colourMode);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      smoke.canvas,
      MARGIN,
      MARGIN,
      gridWidth - 2 * MARGIN,
      gridHeight - 2 * MARGIN,
      0,
      0,
      width,
      height,
    );
    // smoke tints the paper, so the grid shows through it
    ctx.globalCompositeOperation = "multiply";
    ctx.drawImage(paper, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(obstacle, 0, 0);
  };
};
