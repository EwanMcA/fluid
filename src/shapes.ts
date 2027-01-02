// Obstacles that can be placed in the flow. Each one is a test for whether a
// point is solid, in grid cells relative to the obstacle's centre: x points
// downstream (right) and y points down the screen.
type SolidTest = (x: number, y: number) => boolean;

const radians = (degrees: number) => (degrees * Math.PI) / 180;

// NACA 4-digit wing section, centred on the middle of its chord.
// camber, camberPosition and thickness are fractions of the chord; a positive
// angle (in degrees) tilts the nose up.
const airfoil = (
  chord: number,
  camber: number,
  camberPosition: number,
  thickness: number,
  angle: number,
): SolidTest => {
  const cos = Math.cos(radians(angle));
  const sin = Math.sin(radians(angle));

  return (x, y) => {
    const t = (x * cos + y * sin) / chord + 0.5; // 0 at the nose, 1 at the tail
    if (t < 0 || t > 1) return false;
    const height = x * sin - y * cos; // above the chord line

    const p = camberPosition;
    const camberLine =
      t < p
        ? (camber / p ** 2) * (2 * p * t - t ** 2)
        : (camber / (1 - p) ** 2) * (1 - 2 * p + 2 * p * t - t ** 2);
    const halfThickness =
      5 *
      thickness *
      (0.2969 * Math.sqrt(t) -
        0.126 * t -
        0.3516 * t ** 2 +
        0.2843 * t ** 3 -
        0.1015 * t ** 4);

    // the tail tapers to nothing, so keep it thick enough to cover whole cells
    return (
      Math.abs(height - camberLine * chord) <=
      Math.max(halfThickness * chord, 1)
    );
  };
};

const at =
  (centreX: number, centreY: number, shape: SolidTest): SolidTest =>
  (x, y) =>
    shape(x - centreX, y - centreY);

// Enlarges a shape about its centre.
const scaled =
  (scale: number, shape: SolidTest): SolidTest =>
  (x, y) =>
    shape(x / scale, y / scale);

const circle =
  (radius: number): SolidTest =>
  (x, y) =>
    x ** 2 + y ** 2 <= radius ** 2;

// Filled outline through a list of [x, y] corners. A point is inside if a line
// drawn from it to the right crosses the outline an odd number of times.
const polygon = (corners: [number, number][]): SolidTest => {
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];

  return (x, y) => {
    // skip points that are clearly outside, as checking every side is slow
    if (x < left || x > right || y < top || y > bottom) return false;

    let inside = false;
    for (let n = 0; n < corners.length; n++) {
      const [x1, y1] = corners[n];
      const [x2, y2] = corners[(n + 1) % corners.length];
      if (y1 > y !== y2 > y && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1)) {
        inside = !inside;
      }
    }
    return inside;
  };
};

const anyOf =
  (...shapes: SolidTest[]): SolidTest =>
  (x, y) =>
    shapes.some((isSolid) => isSolid(x, y));

const wing = airfoil(76, 0.04, 0.4, 0.14, 8);
const flap = at(47, 13, airfoil(28, 0.04, 0.4, 0.14, 32));

// Side view of an ordinary saloon car, driving to the left. The bottom of the
// wheels is at y = 0.
const car = anyOf(
  at(-37, -9, circle(9)), // front wheel
  at(37, -9, circle(9)), // rear wheel
  // body, clockwise from the front bumper
  polygon([
    [-62, -8],
    [-62, -16],
    [-59, -20],
    [-50, -23],
    [-28, -26],
    [-10, -37],
    [-3, -39.5],
    [6, -40],
    [16, -39],
    [24, -36.5],
    [42, -27.5],
    [58, -26],
    [61, -23],
    [62, -10],
    [59, -6],
    [-59, -5],
  ]),
);

// Side view of a Formula One car, driving to the left. Parts are at least two
// cells thick so that air cannot leak through them.
const formulaOneCar = anyOf(
  at(-41, 3.5, circle(8.5)), // front wheel
  at(44, 3.5, circle(8.5)), // rear wheel
  at(-7, -7, circle(3.8)), // helmet
  // front wing
  polygon([
    [-68, 8],
    [-67, 5.5],
    [-52, 8.5],
    [-52, 11],
    [-68, 11],
  ]),
  // body, clockwise from the tip of the nose
  polygon([
    [-64, 6],
    [-50, 1],
    [-34, -3],
    [-14, -5],
    [-3, -5],
    [-1, -13],
    [3, -14.5],
    [10, -12.5],
    [28, -5],
    [56, -1],
    [56, 4],
    [48, 8.5],
    [-28, 8.5],
    [-34, 6],
    [-60, 9],
  ]),
  // halo, the bar that protects the driver's head
  polygon([
    [-19, -4],
    [-14, -9.5],
    [0, -10],
    [0, -8],
    [-13, -7.5],
    [-16, -4],
  ]),
  // rear wing and the pillar that holds it up
  polygon([
    [53, -13],
    [67, -15],
    [67, -5],
    [57, -5],
  ]),
  polygon([
    [56, -6],
    [60, -6],
    [56, 3],
    [52, 3],
  ]),
);

// Flat ground across the whole width, filling everything below its surface.
const ground =
  (surfaceY: number): SolidTest =>
  (_x, y) =>
    y >= surfaceY;

// The cars on a road, whose surface is at the bottom of their wheels. They sit
// below the centre to leave more room for air above.
const carOnRoad = anyOf(ground(50), at(0, 50, car));
// moved downstream a little, to keep its nose clear of the inlet
const formulaOneCarOnRoad = anyOf(
  ground(50),
  at(8, 35, scaled(1.25, formulaOneCar)),
);

export const SHAPES = {
  circle: {
    label: "Circle",
    isSolid: (x, y) => x ** 2 + y ** 2 < 200,
  },
  square: {
    label: "Square",
    isSolid: (x, y) => Math.max(Math.abs(x), Math.abs(y)) <= 13,
  },
  triangle: {
    label: "Triangle",
    // points upstream
    isSolid: (x, y) => x <= 15 && Math.abs(y) <= (x + 15) * 0.58,
  },
  plate: {
    label: "Flat plate",
    isSolid: (x, y) => Math.abs(x) <= 2 && Math.abs(y) <= 18,
  },
  teardrop: {
    label: "Teardrop",
    isSolid: airfoil(70, 0, 0.5, 0.36, 0),
  },
  airfoil: {
    label: "Airfoil",
    isSolid: airfoil(90, 0.04, 0.4, 0.12, 10),
  },
  wing: {
    label: "Plane wing with flap",
    isSolid: anyOf(wing, flap),
  },
  car: {
    label: "Car",
    isSolid: carOnRoad,
  },
  formulaOneCar: {
    label: "Formula One car",
    isSolid: formulaOneCarOnRoad,
  },
} satisfies Record<string, { label: string; isSolid: SolidTest }>;

export type ShapeName = keyof typeof SHAPES;

export const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[];

export const DEFAULT_SHAPE: ShapeName = "circle";
