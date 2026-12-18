import type { AnimalSpecies } from "@opika/domain";
import { MASCOT_SHAPES } from "../../ui/mascot-shapes";
import { SANTA_HAT_ASPECT, SantaHat } from "./SantaHat";
import { type Clock, seasonalKindNow } from "./season";

/**
 * left / top / width as fractions of the lying mascot's svg box (the gallery title cat or dog).
 * Each is tuned to its own head: the dog's ears sit lower and wider than the cat's.
 */
const LYING_HAT = {
  cat: { left: 0.075, top: -0.45, width: 0.36 },
  dog: { left: 0.15, top: -0.43, width: 0.38 },
} as const satisfies Record<AnimalSpecies, { left: number; top: number; width: number }>;

/**
 * The hat for `Mascot`'s `accessory` slot, drawn inside the mascot's own svg in its viewBox units,
 * so it scales with the animal at every size. Pass the same `kind` the `lie` mascot has.
 */
export function SeasonalMascotHat({ kind, clock }: { kind: AnimalSpecies; clock?: Clock }) {
  if (seasonalKindNow(clock) === "none") return null;
  const { w, h } = MASCOT_SHAPES[`${kind}-lie`];
  const at = LYING_HAT[kind];
  const width = at.width * w;
  return (
    <SantaHat
      data-testid="seasonal-mascot-hat"
      x={at.left * w}
      y={at.top * h}
      width={width}
      height={width * SANTA_HAT_ASPECT}
    />
  );
}
