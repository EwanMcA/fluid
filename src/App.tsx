import { useEffect, useRef } from "react";

import Simulation from "./simulation";

import { draw } from "./utils";
import Canvas from "./Canvas";
import styles from "./App.module.css";

const WIDTH = 300;
const HEIGHT = 200;
const scaleX = 5;
const scaleY = 4;

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    document.title = "Fluid Simulation";
    const ctx = canvasRef.current?.getContext("2d");
    const simulation = new Simulation(WIDTH, HEIGHT, 40);

    const onMouseMove = (e: MouseEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // read the rect on every event so scrolling/layout changes are honoured,
      // and map via the rendered size in case CSS scales the canvas
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
      simulation.addSmoke(x, y);
    };
    window.addEventListener("mousemove", onMouseMove);

    let frameId = 0;
    const update = () => {
      simulation.step();

      if (ctx) {
        const { dye, map } = simulation.getState();
        draw(ctx, dye, map, WIDTH, HEIGHT);
      }
      frameId = requestAnimationFrame(update);
    };

    update();

    // Without this, every remount (React StrictMode mounts effects twice in
    // development, as does hot reloading) left another simulation running
    // and drawing to the same canvas, plus another mouse listener.
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("mousemove", onMouseMove);
    };
  }, []);

  return (
    <div className={styles.app_container}>
      <h1>Fluid Simulation</h1>
      <Canvas canvasRef={canvasRef} width={WIDTH*scaleX} height={HEIGHT*scaleY} />
    </div>
  );
}

export default App;
