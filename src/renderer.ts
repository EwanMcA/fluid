import Simulation from "./simulation";
import { Dye } from "./types";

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
    for (let x = spacing; x < width; x += spacing) ctx.fillRect(x, 0, 1, height);
    for (let y = spacing; y < height; y += spacing) ctx.fillRect(0, y, width, 1);
  };
  drawLines(MINOR_SPACING, MINOR_LINE_COLOUR);
  drawLines(MAJOR_SPACING, MAJOR_LINE_COLOUR);
  return ctx.canvas;
};

// Draws the obstacle from its exact outline rather than from the grid cells it
// fills, with each pixel's opacity set by how much of it is covered.
const drawObstacle = (
  simulation: Simulation,
  width: number,
  height: number,
) => {
  const ctx = createLayer(width, height);
  ctx.fillStyle = OBSTACLE_COLOUR;

  // the outline passes within a cell of the solid cells, so find their extent
  // and only sample there
  const { map } = simulation.getState();
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 1; i < simulation.width - 1; i++) {
    for (let j = 1; j < simulation.height - 1; j++) {
      if (map[i * simulation.height + j] !== 0) continue;
      left = Math.min(left, i);
      right = Math.max(right, i);
      top = Math.min(top, j);
      bottom = Math.max(bottom, j);
    }
  }
  const firstPixel = (cell: number) => (cell - 1 - MARGIN) * CELL_SIZE;
  const endPixel = (cell: number) => (cell + 2 - MARGIN) * CELL_SIZE;

  for (let pixelX = firstPixel(left); pixelX < endPixel(right); pixelX++) {
    for (let pixelY = firstPixel(top); pixelY < endPixel(bottom); pixelY++) {
      let covered = 0;
      for (let a = 0; a < OBSTACLE_SAMPLES; a++) {
        for (let b = 0; b < OBSTACLE_SAMPLES; b++) {
          // whole numbers are the centres of cells, hence the half
          const x = (pixelX + (a + 0.5) / OBSTACLE_SAMPLES) / CELL_SIZE - 0.5;
          const y = (pixelY + (b + 0.5) / OBSTACLE_SAMPLES) / CELL_SIZE - 0.5;
          if (simulation.isObstacle(x + MARGIN, y + MARGIN)) covered++;
        }
      }
      if (covered > 0) {
        ctx.globalAlpha = covered / OBSTACLE_SAMPLES ** 2;
        ctx.fillRect(pixelX, pixelY, 1, 1);
      }
    }
  }
  return ctx.canvas;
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

  const updateSmoke = (dye: Dye) => {
    const { data } = smokeImage;
    const pixelOf = (cell: number) =>
      (Math.floor(cell / gridHeight) + (cell % gridHeight) * gridWidth) * 4;

    dye.forEach((channel, c) => {
      for (let i = 0; i < gridWidth; i++) {
        for (let j = 0; j < gridHeight; j++) {
          data[(i + j * gridWidth) * 4 + c] = channel[i * gridHeight + j] * 255;
        }
      }
      for (const { cell, neighbours } of solidEdges) {
        let total = 0;
        for (const neighbour of neighbours) total += channel[neighbour];
        data[pixelOf(cell) + c] = (total / neighbours.length) * 255;
      }
    });
    smoke.putImageData(smokeImage, 0, 0);
  };

  return () => {
    updateSmoke(simulation.getState().dye);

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
