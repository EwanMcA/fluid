import { RefObject, useEffect } from "react";

type CanvasProps = {
  width: number;
  height: number;
  canvasRef: RefObject<HTMLCanvasElement>;
};

const Canvas = ({ width, height, canvasRef }: CanvasProps) => {
  useEffect(() => {
    const resizeCanvas = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      }
    };

    window.addEventListener("resize", resizeCanvas);
    return () => {
      window.removeEventListener("resize", resizeCanvas);
    };
  }, [canvasRef]);

  return <canvas id="canvas" ref={canvasRef} width={width} height={height} />;
};

export default Canvas;
