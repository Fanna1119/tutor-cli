import type { TutorState, LearningMethod } from "./state.ts";
import { ALL_METHODS } from "./state.ts";

/**
 * After each round, adjust the session difficulty and per-method weights.
 *
 * Difficulty logic (based on last 10 answers):
 *   ≥ 80 % correct → difficulty goes up
 *   ≤ 40 % correct → difficulty goes down
 *
 * Weight logic:
 *   Methods where the user struggles get higher weight (more exposure).
 *   Methods where the user excels get lower weight (less repetition).
 */
export function adaptDifficulty(state: TutorState): void {
  const recent = state.sessionLog.slice(-10);
  if (recent.length >= 3) {
    const accuracy = recent.filter((l) => l.correct).length / recent.length;
    if (accuracy >= 0.8 && state.difficulty < 5) {
      state.difficulty = Math.min(5, state.difficulty + 1);
    } else if (accuracy <= 0.4 && state.difficulty > 1) {
      state.difficulty = Math.max(1, state.difficulty - 1);
    }
  }

  // Recompute weights for each method
  for (const method of ALL_METHODS as LearningMethod[]) {
    const ms = state.methodStats[method];
    if (ms.attempts === 0) {
      ms.weight = 1; // Untried methods keep neutral weight
      continue;
    }
    const accuracy = ms.correct / ms.attempts;
    // Weight = 2 − (accuracy × 1.5), clamped to [0.3, 2.0]
    // Accuracy 0 → weight 2.0 (maximum exposure)
    // Accuracy 1 → weight 0.5 (still shown, just less often)
    ms.weight = Math.min(2, Math.max(0.3, 2 - accuracy * 1.5));
  }
}

/**
 * Weighted-random pick of the next learning method.
 * Only considers methods for which questions actually exist.
 */
export function pickMethod(state: TutorState): LearningMethod {
  const available = (ALL_METHODS as LearningMethod[]).filter((m) =>
    state.questions.some((q) => q.type === m),
  );
  if (available.length === 0) return "flashcard";

  const weights = available.map((m) => state.methodStats[m].weight);
  const total = weights.reduce((a, b) => a + b, 0);
  let rand = Math.random() * total;

  for (let i = 0; i < available.length; i++) {
    rand -= weights[i] ?? 0;
    if (rand <= 0) return available[i] ?? "flashcard";
  }
  return available[available.length - 1] ?? "flashcard";
}
