import { FlowBuilder } from "flowneer";
import { ask, print, hr, closeRl } from "./plugins/cli.ts";
import {
  loadQuestions,
  saveQuestions,
  generateQuestions,
} from "./questions.ts";
import { loadProgress, saveProgress, defaultMethodStats } from "./progress.ts";
import { adaptDifficulty, pickMethod } from "./adaptive.ts";
import { runFlashcard } from "./methods/flashcard.ts";
import { runCloze } from "./methods/cloze.ts";
import { runQA } from "./methods/qa.ts";
import { runQuiz } from "./methods/quiz.ts";
import { runMatching } from "./methods/matching.ts";
import { runSequencing } from "./methods/sequencing.ts";
import { runSelfExplain } from "./methods/selfExplain.ts";
import type { TutorState, LearningMethod } from "./state.ts";

// ─── Method registry ──────────────────────────────────────────────────────────

const METHOD_RUNNERS: Record<LearningMethod, (s: TutorState) => Promise<void>> =
  {
    flashcard: runFlashcard,
    cloze: runCloze,
    qa: runQA,
    self_explain: runSelfExplain,
    quiz: runQuiz,
    matching: runMatching,
    sequencing: runSequencing,
  };

type MenuItem = [LearningMethod, string];
const METHOD_MENU: MenuItem[] = [
  ["flashcard", "1. Flashcard           – Q&A card with self-grade"],
  ["cloze", "2. Cloze Deletion      – fill in the blank"],
  ["qa", "3. Q&A Drill           – open-ended question"],
  ["self_explain", "4. Self-Explanation    – explain a concept from memory"],
  ["quiz", "5. Quiz                – MCQ / True-False / short answer"],
  ["matching", "6. Matching            – pair terms with definitions"],
  ["sequencing", "7. Sequencing          – order steps / events"],
];

// ─── Stats helper ─────────────────────────────────────────────────────────────

function printStats(s: TutorState): void {
  hr();
  print("📊  PERFORMANCE STATS");
  hr();
  print(
    `Topic: "${s.topic}"   Difficulty: ${s.difficulty}/5` +
      `   Session: ${s.sessionCorrect}/${s.sessionTotal}`,
  );
  print("");
  let hasData = false;
  for (const [method, ms] of Object.entries(s.methodStats)) {
    if (ms.attempts === 0) continue;
    hasData = true;
    const pct = Math.round((ms.correct / ms.attempts) * 100);
    const filled = Math.round(pct / 10);
    const bar = "█".repeat(filled) + "░".repeat(10 - filled);
    print(
      `  ${method.padEnd(14)}  ${bar}  ${String(pct).padStart(3)}%  (${ms.correct}/${ms.attempts})`,
    );
  }
  if (!hasData) print("  No attempts recorded yet.");
  print("");
}

// ─── Main flow ────────────────────────────────────────────────────────────────

const flow = new FlowBuilder<TutorState>()
  // ── 1. Greet & ask topic ─────────────────────────────────────────────────
  .startWith(async (s) => {
    print("");
    hr("═");
    print("  🎓  AI DYNAMIC STUDY TUTOR");
    hr("═");
    print("");
    s.topic = await ask("What would you like to study? ");
    print("");
  })
  // ── 2. Load or generate questions ────────────────────────────────────────
  .then(async (s) => {
    const saved = loadQuestions(s.topic);
    if (saved) {
      s.questions = saved;
      print(`✅  Loaded ${saved.length} saved questions about "${s.topic}".`);
      const regen = await ask("Re-generate questions? [y/N]: ");
      if (regen.toLowerCase() === "y") {
        print("🤖  Generating new questions… (15–30 s)");
        s.questions = await generateQuestions(s.topic);
        saveQuestions(s.topic, s.questions);
        print(`✅  Generated ${s.questions.length} questions.\n`);
      } else {
        print("");
      }
    } else {
      print(`🤖  Generating questions about "${s.topic}"… (15–30 s)`);
      s.questions = await generateQuestions(s.topic);
      saveQuestions(s.topic, s.questions);
      print(`✅  Generated ${s.questions.length} questions.\n`);
    }
  })
  // ── 3. Load progress & merge SM-2 data ───────────────────────────────────
  .then(async (s) => {
    const prog = loadProgress(s.topic);
    if (prog) {
      s.methodStats = prog.methodStats;
      s.difficulty = prog.difficulty;
      for (const q of s.questions) {
        const saved = prog.cards.find((c) => c.id === q.id);
        if (saved) {
          q.easeFactor = saved.easeFactor;
          q.interval = saved.interval;
          q.due = saved.due;
          q.reviewCount = saved.reviewCount;
        }
      }
      print(`📊  Progress loaded. Difficulty: ${s.difficulty}/5\n`);
    } else {
      s.methodStats = defaultMethodStats();
      s.difficulty = 2;
      print(`🆕  Starting fresh. Difficulty: ${s.difficulty}/5\n`);
    }
    s.sessionCorrect = 0;
    s.sessionTotal = 0;
    s.sessionLog = [];
  })
  // ── Session loop ──────────────────────────────────────────────────────────
  .anchor("session")
  // ── 4. Method selection ──────────────────────────────────────────────────
  .then(async (s) => {
    const autoMethod = pickMethod(s);
    const autoLabel =
      METHOD_MENU.find(([m]) => m === autoMethod)?.[1] ?? autoMethod;

    hr();
    print(`\n🎯  Suggested next: ${autoLabel}`);
    print("\n    Choose a different method, or just press Enter to accept:\n");
    METHOD_MENU.forEach(([, label]) => print(`      ${label}`));
    print("\n      s = stats    q = quit\n");

    const choice = await ask("Choice [Enter / 1-7 / s / q]: ");

    if (choice === "q" || choice === "quit") return "#end";

    if (choice === "s" || choice === "stats") {
      printStats(s);
      return "#session";
    }

    const num = parseInt(choice);
    if (num >= 1 && num <= 7) {
      s.sessionMethod = METHOD_MENU[num - 1]![0];
    } else {
      s.sessionMethod = autoMethod;
    }
  })
  // ── 5. Run chosen method ─────────────────────────────────────────────────
  .then(async (s) => {
    if (!s.sessionMethod) return;
    await METHOD_RUNNERS[s.sessionMethod](s);
  })
  // ── 6. Adapt, save, ask to continue ──────────────────────────────────────
  .then(async (s) => {
    adaptDifficulty(s);
    saveProgress(s.topic, {
      methodStats: s.methodStats,
      difficulty: s.difficulty,
      cards: s.questions,
    });

    const acc =
      s.sessionTotal > 0
        ? `${s.sessionCorrect}/${s.sessionTotal} correct`
        : "no questions yet";
    print(`\nSession: ${acc}   Difficulty: ${s.difficulty}/5`);

    const cont = await ask("Continue? [Enter = yes   q = quit   s = stats]: ");

    if (cont === "q" || cont === "quit") return "#end";
    if (cont === "s" || cont === "stats") printStats(s);
    return "#session";
  })
  // ── End ──────────────────────────────────────────────────────────────────
  .anchor("end")
  .then(async (s) => {
    hr("═");
    print("\n  🏁  STUDY SESSION COMPLETE");
    hr("═");
    printStats(s);
    print("Your progress has been saved. See you next time!\n");
    closeRl();
  });

// ─── Bootstrap ───────────────────────────────────────────────────────────────

const initialState: TutorState = {
  topic: "",
  questions: [],
  currentQuestion: null,
  userInput: "",
  sessionCorrect: 0,
  sessionTotal: 0,
  methodStats: {} as TutorState["methodStats"],
  difficulty: 2,
  sessionMethod: null,
  sessionLog: [],
};

await flow.run(initialState);
