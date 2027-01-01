import { useEffect, useRef, useState } from "react";

import Simulation from "./simulation";

import { DEFAULT_SHAPE, SHAPES, SHAPE_NAMES, ShapeName } from "./shapes";
import { canvasSize, createRenderer, toGrid } from "./renderer";
import Canvas from "./Canvas";
import styles from "./App.module.css";

const WIDTH = 300;
const HEIGHT = 200;
const CANVAS_SIZE = canvasSize(WIDTH, HEIGHT);

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shape, setShape] = useState<ShapeName>(DEFAULT_SHAPE);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    const simulation = new Simulation(WIDTH, HEIGHT, 40, shape);
    const render = ctx && createRenderer(ctx, simulation);

    const onPointer = (e: PointerEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      // read the rect on every event so scrolling/layout changes are honoured,
      // and map via the rendered size in case CSS scales the canvas
      const rect = canvas.getBoundingClientRect();
      const { x, y } = toGrid(
        simulation,
        (e.clientX - rect.left) / rect.width,
        (e.clientY - rect.top) / rect.height,
      );
      simulation.addSmoke(x, y);
    };
    // pointer events cover mouse, touch and pen; pointerdown makes taps work
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("pointermove", onPointer);

    let frameId = 0;
    const update = () => {
      simulation.step();
      render?.();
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
    <main className={styles.page}>
      <div className={styles.content}>
        <header className={styles.header}>
          <h1>Fluid Simulation</h1>
          <label className={styles.shape_menu}>
            <span>Shape</span>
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
        <Canvas canvasRef={canvasRef} {...CANVAS_SIZE} />
        <p className={styles.hint}>Move across the flow to add smoke.</p>
      </div>
    </main>
  );
}

export default App;
