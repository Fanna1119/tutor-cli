import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import { callLlm } from "../callLlm.ts";
import type { TutorState } from "../state.ts";

/**
 * Self-explanation prompt: the user sees only a concept name and must
 * write a full explanation from memory. The LLM scores it 0–100 and
 * gives constructive feedback.
 */
export async function runSelfExplain(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "self_explain");
  if (!card?.front) {
    print("No self-explanation questions available for this topic yet.\n");
    return;
  }

  hr();
  print("💭  SELF-EXPLANATION");
  hr();
  print(
    `\nExplain this concept IN YOUR OWN WORDS (no notes!):\n\n  📌  ${card.front}\n`,
  );
  print(
    "Type your explanation below. Press Enter on a blank line when done.\n",
  );

  // Multi-line input: stop on two consecutive empty lines or single blank after text
  const lines: string[] = [];
  let consecutive_blanks = 0;
  while (true) {
    const line = await ask("");
    if (line === "") {
      consecutive_blanks++;
      if (consecutive_blanks >= 1 && lines.length > 0) break;
    } else {
      consecutive_blanks = 0;
      lines.push(line);
    }
  }
  const explanation = lines.join("\n").trim();

  if (!explanation) {
    print("\n⚠️  Nothing entered — skipping.\n");
    return;
  }

  print("\n⏳  Evaluating your explanation…\n");

  const verdict = await callLlm(
    `Concept: "${card.front}"\n` +
      `Ideal explanation: "${card.back}"\n` +
      `Student's explanation: "${explanation}"\n\n` +
      `Score the student's explanation from 0 to 100 based on accuracy and completeness.\n` +
      `Then give 2-3 sentences of constructive feedback.\n` +
      `Format:\nSCORE: <number>\nFEEDBACK: <feedback text>`,
  );

  const scoreMatch = verdict.match(/SCORE:\s*(\d+)/i);
  const feedbackMatch = verdict.match(/FEEDBACK:\s*([\s\S]+)/i);
  const score = scoreMatch
    ? Math.min(100, Math.max(0, parseInt(scoreMatch[1] ?? "50")))
    : 50;
  const feedback = feedbackMatch ? feedbackMatch[1]?.trim() : verdict.trim();

  const correct = score >= 60;
  const bar =
    "█".repeat(Math.round(score / 10)) +
    "░".repeat(10 - Math.round(score / 10));

  print(`Score:    ${bar}  ${score}/100`);
  print(`Feedback: ${feedback}\n`);
  if (card.back) print(`Model:    ${card.back}\n`);

  const grade = score >= 85 ? 5 : score >= 65 ? 4 : score >= 45 ? 3 : 2;
  updateCard(card, grade);
  recordResult(state, "self_explain", correct);
}

function recordResult(
  state: TutorState,
  method: "self_explain",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
