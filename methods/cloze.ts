import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import { callLlm } from "../callLlm.ts";
import type { TutorState } from "../state.ts";

/**
 * Cloze deletion: fill-in-the-blank with up to 3 attempts and LLM hints.
 */
export async function runCloze(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "cloze");
  if (!card?.clozeText || !card.clozeAnswer) {
    print("No cloze questions available for this topic yet.\n");
    return;
  }

  hr();
  print("✏️   CLOZE DELETION");
  hr();
  print(`\nFill in the blank:\n\n  ${card.clozeText}\n`);

  let attempts = 0;
  let correct = false;

  while (attempts < 3) {
    const answer = await ask("Your answer: ");

    const verdict = await callLlm(
      `Correct answer: "${card.clozeAnswer}"\n` +
        `Student answer: "${answer}"\n` +
        `Is the student's answer correct? Accept synonyms and minor misspellings.\n` +
        `Reply with ONLY "correct" or "incorrect".`,
    );

    correct = verdict.toLowerCase().startsWith("correct");
    attempts++;

    if (correct) {
      print(`\n✅  Correct! The answer is: ${card.clozeAnswer}\n`);
      break;
    } else if (attempts < 3) {
      const hint = await callLlm(
        `Sentence: "${card.clozeText}"\nAnswer: "${card.clozeAnswer}"\n` +
          `Student guessed: "${answer}" (wrong).\n` +
          `Give a one-sentence hint without revealing the answer.`,
      );
      print(`\n💡  Hint: ${hint}\n`);
    } else {
      print(`\n❌  The answer was: ${card.clozeAnswer}\n`);
    }
  }

  const grade = correct ? (attempts === 1 ? 5 : 4) : 2;
  updateCard(card, grade);
  recordResult(state, "cloze", correct);
}

function recordResult(
  state: TutorState,
  method: "cloze",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
