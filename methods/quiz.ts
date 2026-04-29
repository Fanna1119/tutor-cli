import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import { callLlm } from "../callLlm.ts";
import type { TutorState } from "../state.ts";

/**
 * Text-based quiz: MCQ, True/False, or short-answer.
 */
export async function runQuiz(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "quiz");
  if (!card?.question) {
    print("No quiz questions available for this topic yet.\n");
    return;
  }

  hr();
  print("📝  QUIZ");
  hr();
  print(`\n${card.question}\n`);

  let correct = false;

  if (
    card.quizType === "mcq" &&
    Array.isArray(card.choices) &&
    card.choices.length > 0
  ) {
    card.choices.forEach((c, i) => print(`  ${i + 1}. ${c}`));
    print("");
    const ans = await ask("Enter the number of your answer: ");
    const idx = parseInt(ans) - 1;
    correct = idx === card.correctIndex;

    if (correct) {
      print("\n✅  Correct!\n");
    } else {
      const correctNum = (card.correctIndex ?? 0) + 1;
      const correctText = card.choices[card.correctIndex ?? 0];
      print(`\n❌  Incorrect. The answer was: ${correctNum}. ${correctText}\n`);
    }
  } else if (card.quizType === "tf") {
    const ans = await ask("True or False? [t / f]: ");
    const given = ans.toLowerCase().startsWith("t") ? "true" : "false";
    correct = given === (card.correctAnswer ?? "").toLowerCase();

    if (correct) {
      print("\n✅  Correct!\n");
    } else {
      print(`\n❌  Incorrect. The answer was: ${card.correctAnswer}\n`);
    }
  } else {
    // Short answer – use LLM evaluation
    const ans = await ask("Your answer: ");
    const verdict = await callLlm(
      `Question: "${card.question}"\n` +
        `Expected answer: "${card.correctAnswer}"\n` +
        `Student answer: "${ans}"\n` +
        `Is this correct? Reply ONLY "correct" or "incorrect".`,
    );
    correct = verdict.toLowerCase().startsWith("correct");

    if (correct) {
      print("\n✅  Correct!\n");
    } else {
      print(
        `\n❌  Incorrect. The expected answer was: ${card.correctAnswer}\n`,
      );
    }
  }

  const grade = correct ? 5 : 2;
  updateCard(card, grade);
  recordResult(state, "quiz", correct);
}

function recordResult(
  state: TutorState,
  method: "quiz",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
