# Fluid Simulation

An interactive 2D wind tunnel that runs in the browser. Streams of coloured
smoke flow past an obstacle; choose its shape from the menu, and move the
pointer (or drag a finger) across the flow to add smoke of your own. Smoke can be
coloured by stream or by speed.

Built with React, TypeScript and Vite. The simulation itself has no
dependencies.

## Development

```sh
yarn install
yarn dev      # start a development server
yarn lint     # check the code
yarn build    # type-check and build to dist/
```

Pushing to `main` deploys to GitHub Pages.

## Code

- `src/simulation.ts`: the fluid solver
- `src/shapes.ts`: the obstacle shapes
- `src/renderer.ts`: drawing the simulation to a canvas
- `src/App.tsx`: the page and its controls
