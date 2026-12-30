// colour used for solid cells (walls and obstacles)
const SOLID_COLOUR = [80, 90, 110];

export const draw = (
  ctx: CanvasRenderingContext2D,
  field: Float32Array,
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
      //const value = (field[i-1][j-1] + field[i+1][j-1]
          //+ field[i-1][j + 1] + field[i+1][j+1])*10 / 4;
      const cell = i * fieldHeight + j;
      const value = field[cell];

      // fill in scaled up canvas image data
      for (let x = 0; x < scaleX; x++) {
        for (let y = 0; y < scaleY; y++) {
          const index = ((i * scaleX + x) + (j * scaleY + y) * ctx.canvas.width) * 4;
          if (map[cell] === 0) {
            imageData.data[index] = SOLID_COLOUR[0];
            imageData.data[index + 1] = SOLID_COLOUR[1];
            imageData.data[index + 2] = SOLID_COLOUR[2];
          } else {
            imageData.data[index] = 255 * value;
            imageData.data[index + 1] = 255 * value;
            imageData.data[index + 2] = 255 * value;
          }
          imageData.data[index + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);
};
