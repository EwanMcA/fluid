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

const wing = airfoil(76, 0.04, 0.4, 0.14, 8);
const flap = at(47, 13, airfoil(28, 0.04, 0.4, 0.14, 32));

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
    isSolid: (x, y) => wing(x, y) || flap(x, y),
  },
} satisfies Record<string, { label: string; isSolid: SolidTest }>;

export type ShapeName = keyof typeof SHAPES;

export const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[];

export const DEFAULT_SHAPE: ShapeName = "circle";
