type Point = [number, number];
type Edge = Point[];

const SPINE = 256;
const OUTER = 108;
const MID = 0.5;

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function cubic(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return [a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]];
}

const top = (u: number) => cubic([OUTER, 124], [176, 150], [236, 170], [SPINE, 206], u);
const bottom = (u: number) => cubic([OUTER, 334], [176, 352], [226, 374], [SPINE, 404], u);

function at(u: number, v: number): Point {
  const a = top(u);
  const b = bottom(u);
  return [lerp(a[0], b[0], v), lerp(a[1], b[1], v)];
}

function sample(fn: (t: number) => Point, steps = 24): Edge {
  return Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));
}

// Jigsaw knob in edge-local coordinates: [along, across].
const knob: [Point, Point, Point][] = [
  [[0.36, 0], [0.44, 0.02], [0.43, 0.08]],
  [[0.41, 0.16], [0.36, 0.2], [0.4, 0.27]],
  [[0.44, 0.35], [0.56, 0.35], [0.6, 0.27]],
  [[0.64, 0.2], [0.59, 0.16], [0.57, 0.08]],
  [[0.56, 0.02], [0.64, 0], [0.7, 0]],
];

function jigsaw(base: (t: number) => Point, side: 1 | -1, shift = 0, size = 1): Edge {
  const start = base(0);
  const end = base(1);
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const len = Math.hypot(dx, dy);
  const nx = (-dy / len) * side;
  const ny = (dx / len) * side;
  const along = (t: number) => 0.5 + shift + (t - 0.5) * size;
  const place = ([t, n]: Point): Point => {
    const [x, y] = base(along(t));
    return [x + nx * n * len * 0.9 * size, y + ny * n * len * 0.9 * size];
  };
  const points: Edge = sample((t) => base(t * along(0.3)), 6);
  let from: Point = [0.3, 0];
  for (const [c1, c2, to] of knob) {
    for (let i = 1; i <= 8; i++) points.push(place(cubic(from, c1, c2, to, i / 8)));
    from = to;
  }
  points.push(...sample((t) => base(lerp(along(0.7), 1, t)), 6).slice(1));
  return points;
}

const reverse = (edge: Edge): Edge => [...edge].reverse();
const mirror = (edge: Edge): Edge => edge.map(([x, y]) => [512 - x, y]);

function toPath(edges: Edge[]) {
  const points = edges.flatMap((edge, i) => (i === 0 ? edge : edge.slice(1)));
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`;
}

function center(u: number, v: number, flip: boolean): Point {
  const [x, y] = at(u, v);
  return [flip ? 512 - x : x, y];
}

const h = (u0: number, u1: number, v: number) => (t: number) => at(lerp(u0, u1, t), v);
const w = (u: number, v0: number, v1: number) => (t: number) => at(u, lerp(v0, v1, t));

const V = 0.5;
const topOuter = sample(h(0, MID, 0));
const topInner = sample(h(MID, 1, 0));
const bottomOuter = sample(h(0, MID, 1));
const bottomInner = sample(h(MID, 1, 1));
const leftTop = sample(w(0, 0, V), 2);
const leftBottom = sample(w(0, V, 1), 2);
const spineTop = sample(w(1, 0, V), 2);
const spineBottom = sample(w(1, V, 1), 2);

// Each shared edge is built once and reused in reverse by its neighbour.
const midOuter = jigsaw(h(0, MID, V), -1);
const midInner = jigsaw(h(MID, 1, V), -1, -0.08, 0.85);
const splitTop = jigsaw(w(MID, 0, V), -1, -0.05, 0.85);
const splitBottom = jigsaw(w(MID, V, 1), 1, 0.05, 0.85);

const page: { edges: Edge[]; u: number; v: number; from: string; to: string }[] = [
  { edges: [topOuter, splitTop, reverse(midOuter), reverse(leftTop)], u: MID / 2, v: V / 2, from: "#c49afb", to: "#9a62f8" },
  { edges: [topInner, spineTop, reverse(midInner), reverse(splitTop)], u: (1 + MID) / 2, v: V / 2, from: "#e6d9fd", to: "#cfbcf9" },
  { edges: [midOuter, splitBottom, reverse(bottomOuter), reverse(leftBottom)], u: MID / 2, v: (1 + V) / 2, from: "#c8b2fc", to: "#a68bf8" },
  { edges: [midInner, spineBottom, reverse(bottomInner), reverse(splitBottom)], u: (1 + MID) / 2, v: (1 + V) / 2, from: "#6d55ea", to: "#5a42df" },
];

export const pieces = [false, true].flatMap((flip, side) =>
  page.map((piece, index) => ({
    id: `${side}-${index}`,
    d: toPath(flip ? piece.edges.map(mirror) : piece.edges),
    center: center(piece.u, piece.v, flip),
    from: piece.from,
    to: piece.to,
    // The card each piece comes from: left top, right top, left bottom, right bottom.
    card: (index < 2 ? 0 : 2) + side,
  })),
);
