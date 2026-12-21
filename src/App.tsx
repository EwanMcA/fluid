import { useEffect, useRef } from "react";

import Simulation from "./simulation";

import { draw } from "./utils";
import Canvas from "./Canvas";
import styles from "./App.module.css";

const WIDTH = 150;
const HEIGHT = 100;
const scaleX = 10;
const scaleY = 8;

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    document.title = "Fluid Simulation";
    const ctx = canvasRef.current?.getContext("2d");
    const simulation = new Simulation(WIDTH, HEIGHT, 40);
    const update = () => {
      simulation.step();

      if (ctx) {
        const { dye, map } = simulation.getState();
        draw(ctx, dye, map);
      }
      requestAnimationFrame(update);
    };

    update()
  }, []);

  return (
    <div className={styles.app_container}>
      <h1>Fluid Simulation</h1>
      <Canvas canvasRef={canvasRef} width={WIDTH*scaleX} height={HEIGHT*scaleY} />
    </div>
  );
}

export default App;
