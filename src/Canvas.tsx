import { RefObject } from "react";

type CanvasProps = {
  width: number;
  height: number;
  canvasRef: RefObject<HTMLCanvasElement>;
};

// The canvas keeps a fixed pixel size that is an exact multiple of the
// simulation grid: draw() and the mouse mapping both rely on that, so it
// must not be resized to the window.
const Canvas = ({ width, height, canvasRef }: CanvasProps) => {
  return <canvas id="canvas" ref={canvasRef} width={width} height={height} />;
};

export default Canvas;
