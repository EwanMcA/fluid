import { RefObject } from "react";

type CanvasProps = {
  width: number;
  height: number;
  canvasRef: RefObject<HTMLCanvasElement>;
};

// The canvas's pixel size is fixed at an exact multiple of the simulation grid,
// which the renderer relies on, so width and height must not follow the window. CSS
// scales the result to fit the screen instead.
const Canvas = ({ width, height, canvasRef }: CanvasProps) => {
  return <canvas id="canvas" ref={canvasRef} width={width} height={height} />;
};

export default Canvas;
