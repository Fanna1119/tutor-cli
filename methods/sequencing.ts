import { ask, print, hr } from "../plugins/cli.ts";
import { pickDueCard, updateCard } from "../progress.ts";
import type { TutorState } from "../state.ts";

/**
 * Sequencing / ordering task.
 *
 * The items are shown in their stored (shuffled) order, numbered 1…N.
 * The user types the numbers in the correct sequence, e.g. "3,1,4,2".
 *
 * card.correctOrder is an array where:
 *   correctOrder[pos] = index into card.items that should be at position pos.
 */
export async function runSequencing(state: TutorState): Promise<void> {
  const card = pickDueCard(state.questions, "sequencing");
  if (!card?.items || !card.correctOrder) {
    print("No sequencing questions available for this topic yet.\n");
    return;
  }

  hr();
  print("🔢  SEQUENCING / ORDERING");
  hr();
  if (card.question) print(`\n${card.question}\n`);

  print("Arrange these items in the correct order:");
  card.items.forEach((item, i) => print(`  ${i + 1}.  ${item}`));

  print(
    '\nEnter the correct order as comma-separated numbers (e.g., "3,1,4,2"):',
  );
  const ans = await ask("Your order: ");

  const userOrder = ans.split(/[,\s]+/).map((n) => parseInt(n.trim()) - 1); // convert to 0-based

  let correctCount = 0;
  for (let pos = 0; pos < card.correctOrder.length; pos++) {
    if (userOrder[pos] === card.correctOrder[pos]) correctCount++;
  }

  const correct = correctCount === card.correctOrder.length;
  const ratio = correctCount / card.correctOrder.length;

  if (correct) {
    print("\n✅  Perfect sequence!\n");
  } else {
    print(
      `\n❌  Got ${correctCount}/${card.correctOrder.length} positions correct.`,
    );
    print("\nCorrect order:");
    card.correctOrder.forEach((itemIdx, pos) => {
      print(`  ${pos + 1}.  ${card.items![itemIdx]}`);
    });
    print("");
  }

  const grade = correct ? 5 : ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : 2;
  updateCard(card, grade);
  recordResult(state, "sequencing", correct);
}

function recordResult(
  state: TutorState,
  method: "sequencing",
  correct: boolean,
): void {
  state.sessionTotal++;
  if (correct) state.sessionCorrect++;
  state.sessionLog.push({ method, correct, ts: Date.now() });
  const ms = state.methodStats[method];
  ms.attempts++;
  if (correct) ms.correct++;
}
