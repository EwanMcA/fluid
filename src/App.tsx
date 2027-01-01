import { useEffect, useRef, useState } from "react";

import Simulation from "./simulation";

import { DEFAULT_SHAPE, SHAPES, SHAPE_NAMES, ShapeName } from "./shapes";
import { draw } from "./utils";
import Canvas from "./Canvas";
import styles from "./App.module.css";

const WIDTH = 300;
const HEIGHT = 200;
const scaleX = 5;
const scaleY = 4;

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState<ShapeName>(DEFAULT_SHAPE);

  useEffect(() => {
    document.title = "Fluid Simulation";
    const ctx = canvasRef.current?.getContext("2d");
    const simulation = new Simulation(WIDTH, HEIGHT, 40, shape);

    const onPointer = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // read the rect on every event so scrolling/layout changes are honoured,
      // and map via the rendered size in case CSS scales the canvas
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
      const y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
      simulation.addSmoke(x, y);
    };
    // pointer events cover mouse, touch and pen; pointerdown makes taps work
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("pointermove", onPointer);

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
    // and drawing to the same canvas, plus more pointer listeners.
    return () => {
      cancelAnimationFrame(frameId);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointermove", onPointer);
    };
  }, [shape]); // choosing a shape starts a new simulation

  return (
    <div className={styles.app_container}>
      <header className={styles.header}>
        <h1>Fluid Simulation</h1>
        <label className={styles.shape_menu}>
          Shape
          <select
            value={shape}
            onChange={(e) => setShape(e.target.value as ShapeName)}
          >
            {SHAPE_NAMES.map((name) => (
              <option key={name} value={name}>
                {SHAPES[name].label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className={styles.canvas_area}>
        <Canvas
          canvasRef={canvasRef}
          width={WIDTH * scaleX}
          height={HEIGHT * scaleY}
        />
      </div>
    </div>
  );
}

export default App;
