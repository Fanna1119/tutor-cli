import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import type { TutorState } from "../state.ts";

/**
 * Matching exercise: match terms to definitions.
 * Definitions are labelled A, B, C… (same order as in the question data).
 * User answers "1-A, 2-C, 3-B, 4-D".
 */
export async function runMatching(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "matching");
  if (!card?.terms || !card.definitions || !card.correctPairs) {
    print("No matching questions available for this topic yet.\n");
    return;
  }

  hr();
  print("🔗  MATCHING EXERCISE");
  hr();
  if (card.question) print(`\n${card.question}\n`);

  const letters = "ABCDEFGHIJKLMNOP"
    .slice(0, card.definitions.length)
    .split("");

  print("Terms:");
  card.terms.forEach((t, i) => print(`  ${i + 1}.  ${t}`));

  print("\nDefinitions:");
  card.definitions.forEach((d, i) => print(`  ${letters[i]}.  ${d}`));

  print('\nMatch each term to a definition (e.g., "1-A, 2-C, 3-B, 4-D"):');
  const ans = await ask("Your answer: ");

  // Parse user pairs like "1-A", "2-c"
  const pairs = ans.split(/[,\s]+/).map((p) => p.trim().toUpperCase());
  let correctCount = 0;
  const userMap: Record<number, string> = {};

  for (const pair of pairs) {
    const match = pair.match(/^(\d+)-([A-P])$/);
    if (match) {
      const termIdx = parseInt(match[1]!) - 1;
      userMap[termIdx] = match[2]!;
    }
  }

  for (let i = 0; i < card.terms.length; i++) {
    const correctLetter = letters[card.correctPairs[i]!];
    if (userMap[i] === correctLetter) correctCount++;
  }

  const correct = correctCount === card.terms.length;
  const ratio = correctCount / card.terms.length;

  if (correct) {
    print("\n✅  Perfect match!\n");
  } else {
    print(`\n❌  Got ${correctCount}/${card.terms.length} correct.`);
    print("\nCorrect pairings:");
    card.terms.forEach((t, i) => {
      const defIdx = card.correctPairs![i]!;
      print(
        `  ${i + 1}. ${t}  →  ${letters[defIdx]}.  ${card.definitions![defIdx]}`,
      );
    });
    print("");
  }

  const grade = correct ? 5 : ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : 2;
  updateCard(card, grade);
  recordResult(state, "matching", correct);
}

function recordResult(
  state: TutorState,
  method: "matching",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
