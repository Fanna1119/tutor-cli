import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import type { TutorState } from "../state.ts";

/**
 * Classic flashcard: show the front, let the user think, reveal the back,
 * then ask them to self-grade 1–5 for spaced-repetition scheduling.
 */
export async function runFlashcard(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "flashcard");
  if (!card?.front || !card.back) {
    print("No flashcard questions available for this topic yet.\n");
    return;
  }

  hr();
  print("🃏  FLASHCARD");
  hr();
  print(`\n${card.front}\n`);
  await ask("Press Enter to reveal the answer…");
  print(`\n➜  ${card.back}\n`);

  const gradeStr = await ask(
    "How well did you know it? [1=Blank  2=Wrong  3=Okay  4=Good  5=Perfect]: ",
  );
  const grade = Math.min(5, Math.max(1, parseInt(gradeStr) || 3));
  const correct = grade >= 3;

  updateCard(card, grade);
  recordResult(state, "flashcard", correct);

  print(correct ? "\n✅  Good work!\n" : "\n❌  Keep practising!\n");
}

function recordResult(
  state: TutorState,
  method: "flashcard",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
