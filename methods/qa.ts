import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import { callLlm } from "../callLlm.ts";
import type { TutorState } from "../state.ts";

/**
 * Q&A Drill: open-ended question evaluated by the LLM, with hints on failure.
 */
export async function runQA(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "qa");
  if (!card?.front || !card.back) {
    print("No Q&A questions available for this topic yet.\n");
    return;
  }

  hr();
  print("❓  Q&A DRILL");
  hr();
  print(`\n${card.front}\n`);

  let attempts = 0;
  let correct = false;

  while (attempts < 3) {
    const answer = await ask("Your answer: ");

    const verdict = await callLlm(
      `Question: "${card.front}"\n` +
        `Model answer: "${card.back}"\n` +
        `Student answer: "${answer}"\n\n` +
        `Does the student's answer capture the key idea? Reply with ONLY:\n` +
        `correct\n<one sentence of feedback>\n\nor:\nincorrect\n<one sentence of feedback>`,
    );

    const lines = verdict.trim().split("\n");
    correct = (lines[0] ?? "").toLowerCase().startsWith("correct");
    const feedback = lines.slice(1).join(" ").trim();
    attempts++;

    if (correct) {
      print(`\n✅  Correct! ${feedback}\n`);
      break;
    } else if (attempts < 3) {
      print(`\n❌  Not quite. ${feedback}`);
      const hint = await callLlm(
        `Q: "${card.front}" — A: "${card.back}".\n` +
          `Student said: "${answer}". Give a one-sentence hint without giving the answer away.`,
      );
      print(`\n💡  Hint: ${hint}\n`);
    } else {
      print(`\n❌  Model answer: ${card.back}\n`);
    }
  }

  const grade = correct ? (attempts === 1 ? 5 : 4) : 2;
  updateCard(card, grade);
  recordResult(state, "qa", correct);
}

function recordResult(state: TutorState, method: "qa", correct: boolean): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
