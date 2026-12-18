import type { SVGProps } from "react";

/** The palette has no red and the hat needs one: a local literal, allowlisted, gone with this folder. */
const R = "#E2403A";
/** The cream is the page token (#FAF7F6); the CSS logo hats repeat it as a literal inside their data URI. */
const W = "var(--color-page)";

/** The readable truth: 10 x 8 cells, pompom tip on the right. Never mirrored. */
export const SANTA_HAT_MATRIX = [
  ".....RRRR.",
  "....RRRRRW",
  "...RRRR...",
  "..RRRRR...",
  ".RRRRRRR..",
  ".RRRRRRRR.",
  "WWWWWWWWWW",
  "WWWWWWWWWW",
] as const;

export const SANTA_HAT_ASPECT = 0.8;

type Run = { x: number; y: number; w: number; fill: string };

/** The horizontal runs of each colour, on whole pixels. */
export function santaHatRuns(matrix: readonly string[] = SANTA_HAT_MATRIX): Run[] {
  const runs: Run[] = [];
  matrix.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const cell = row[x];
      if (cell !== "R" && cell !== "W") {
        x += 1;
        continue;
      }
      let end = x;
      while (row[end] === cell) end += 1;
      runs.push({ x, y, w: end - x, fill: cell === "R" ? R : W });
      x = end;
    }
  });
  return runs;
}

/** Each colour as one path of its runs: two elements instead of one rect per run (the HTML budget). */
const PATHS = [R, W].map((fill) => ({
  fill,
  d: santaHatRuns()
    .filter((run) => run.fill === fill)
    .map((run) => `M${run.x} ${run.y}h${run.w}v1h-${run.w}z`)
    .join(""),
}));

/** Decorative pixel hat; size and position come from the caller (an `<svg>` can nest inside another). */
export function SantaHat(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 10 8"
      shapeRendering="crispEdges"
      {...props}
    >
      {PATHS.map((path) => (
        <path key={path.fill} fill={path.fill} d={path.d} />
      ))}
    </svg>
  );
}
