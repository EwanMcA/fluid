import { Colour, Dye } from "./types";

// colour used for solid cells (walls and obstacles)
const SOLID_COLOUR = [80, 90, 110];

// Graph paper behind the smoke. Spacings are in canvas pixels, so the squares
// stay square even though the simulation's cells are not drawn square.
const PAPER_COLOUR: Colour = [248, 250, 252];
const MINOR_LINE_COLOUR: Colour = [231, 236, 243];
const MAJOR_LINE_COLOUR: Colour = [205, 214, 226];
const MINOR_SPACING = 20;
const MAJOR_SPACING = 100;

const backgroundColour = (x: number, y: number): Colour => {
  if (x % MAJOR_SPACING === 0 || y % MAJOR_SPACING === 0) {
    return MAJOR_LINE_COLOUR;
  }
  if (x % MINOR_SPACING === 0 || y % MINOR_SPACING === 0) {
    return MINOR_LINE_COLOUR;
  }
  return PAPER_COLOUR;
};

export const draw = (
  ctx: CanvasRenderingContext2D,
  [red, green, blue]: Dye,
  map: Uint8Array,
  fieldWidth: number,
  fieldHeight: number,
) => {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const imageData = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const scaleX = ctx.canvas.width / fieldWidth;
  const scaleY = ctx.canvas.height / fieldHeight;

  for (let i = 0; i < fieldWidth; i++) {
    for (let j = 0; j < fieldHeight; j++) {
      const cell = i * fieldHeight + j;

      // fill in scaled up canvas image data
      for (let x = 0; x < scaleX; x++) {
        for (let y = 0; y < scaleY; y++) {
          const pixelX = i * scaleX + x;
          const pixelY = j * scaleY + y;
          const index = (pixelX + pixelY * ctx.canvas.width) * 4;
          if (map[cell] === 0) {
            imageData.data[index] = SOLID_COLOUR[0];
            imageData.data[index + 1] = SOLID_COLOUR[1];
            imageData.data[index + 2] = SOLID_COLOUR[2];
          } else {
            // smoke tints the background, so the grid shows through it
            const background = backgroundColour(pixelX, pixelY);
            imageData.data[index] = background[0] * red[cell];
            imageData.data[index + 1] = background[1] * green[cell];
            imageData.data[index + 2] = background[2] * blue[cell];
          }
          imageData.data[index + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
};
