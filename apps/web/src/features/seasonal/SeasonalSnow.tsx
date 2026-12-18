import type { CSSProperties } from "react";
import { type Clock, seasonalKindNow } from "./season";
import "./seasonal.css";

const FLAKES = 46;
/** Flakes from this index on are hidden below `tablet`, leaving 28 on a phone. */
const PHONE_FLAKES = 28;
const FLAKE_SEED = 20261220;

/** A small seeded PRNG, so the server and the client draw the same snow. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type FlakeStyle = CSSProperties & Record<`--seasonal-${string}`, string>;

interface Flake {
  readonly large: boolean;
  readonly violet: boolean;
  readonly style: FlakeStyle;
}

const between = (random: () => number, low: number, high: number) => low + random() * (high - low);

const FLAKE_LIST: readonly Flake[] = (() => {
  const random = mulberry32(FLAKE_SEED);
  return Array.from({ length: FLAKES }, (): Flake => {
    const duration = between(random, 8, 14);
    return {
      large: random() < 0.3,
      violet: random() < 0.5,
      style: {
        left: `${(random() * 98).toFixed(1)}%`,
        opacity: between(random, 0.35, 0.75).toFixed(2),
        animationDuration: `${duration.toFixed(1)}s`,
        // Negative, so the snow is already mid-air on first paint instead of all starting at the top.
        animationDelay: `${(-random() * duration).toFixed(1)}s`,
        "--seasonal-dx": `${Math.round(between(random, -20, 20))}px`,
        "--seasonal-y": `${(random() * 96).toFixed(0)}%`,
      },
    };
  });
})();

/**
 * Decorative pixel snow filling its nearest positioned ancestor; the mount point sets the box
 * through `className` (position, insets, z-index). Plain component, no client JS.
 */
export function SeasonalSnow({
  clock,
  className = "inset-0",
}: {
  clock?: Clock;
  className?: string;
}) {
  if (seasonalKindNow(clock) === "none") return null;
  return (
    <div
      data-testid="seasonal-snow"
      aria-hidden="true"
      className={`seasonal-snow pointer-events-none absolute overflow-hidden ${className}`}
    >
      {FLAKE_LIST.map((flake, index) => (
        <span
          // The list is fixed and never reordered; position is the identity.
          key={index}
          data-flake=""
          className={`seasonal-flake ${flake.large ? "seasonal-flake-lg" : "seasonal-flake-sm"} ${
            flake.violet ? "seasonal-flake-violet" : "seasonal-flake-lilac"
          }${index >= PHONE_FLAKES ? " max-tablet:hidden" : ""}`}
          style={flake.style}
        />
      ))}
    </div>
  );
}
