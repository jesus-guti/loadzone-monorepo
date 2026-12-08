const RPE_COMPARED_TO_ZERO = /\brpe\s*(?:===|==|!==|!=|>=|>)\s*0\b/;
const RPE_USED_AS_TRUTHY = /\.rpe\s*\?(?!\?|\.)/;

export const INLINE_TRAINED_RPE_ERROR =
  "RPE 0 means the player did not train. Use isTrainedRpe or meanTrainedRpe from @repo/database/trained-rpe instead of comparing rpe to 0 or treating rpe as truthy.";

export function isTrainedRpe(
  value: number | null | undefined
): value is number {
  return typeof value === "number" && value > 0;
}

export function meanTrainedRpe(
  values: readonly (number | null | undefined)[]
): number | null {
  const trained = values.filter(isTrainedRpe);
  if (trained.length === 0) {
    return null;
  }
  return trained.reduce((sum, value) => sum + value, 0) / trained.length;
}

export function inlineTrainedRpeLines(source: string): readonly number[] {
  return source
    .split("\n")
    .flatMap((line, index) =>
      RPE_COMPARED_TO_ZERO.test(line) || RPE_USED_AS_TRUTHY.test(line)
        ? [index + 1]
        : []
    );
}
