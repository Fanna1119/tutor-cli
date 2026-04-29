// ─── Learning method types ───────────────────────────────────────────────────

export type LearningMethod =
  | "flashcard"
  | "cloze"
  | "qa"
  | "self_explain"
  | "quiz"
  | "matching"
  | "sequencing";

export const ALL_METHODS: LearningMethod[] = [
  "flashcard",
  "cloze",
  "qa",
  "self_explain",
  "quiz",
  "matching",
  "sequencing",
];

// ─── Question ────────────────────────────────────────────────────────────────

export interface Question {
  id: string;
  type: LearningMethod;
  topic: string;
  difficulty: number; // 1–5

  // Flashcard / Q&A / Self-explain
  front?: string;
  back?: string;

  // Cloze
  clozeText?: string; // sentence with ___ for the blank
  clozeAnswer?: string;

  // Quiz
  question?: string;
  quizType?: "mcq" | "tf" | "short";
  choices?: string[]; // Only for mcq
  correctIndex?: number; // 0-based, only for mcq
  correctAnswer?: string; // For tf ("true"/"false") and short

  // Matching
  terms?: string[];
  definitions?: string[];
  correctPairs?: number[]; // definitions[correctPairs[i]] matches terms[i]

  // Sequencing
  items?: string[];
  correctOrder?: number[]; // items[correctOrder[pos]] is the item at position pos

  // SM-2 spaced-repetition fields
  easeFactor: number; // starts at 2.5
  interval: number; // days until next review
  due: number; // Unix ms timestamp
  reviewCount: number;
}

// ─── Per-method stats ────────────────────────────────────────────────────────

export interface MethodStats {
  attempts: number;
  correct: number;
  weight: number; // adaptive selection weight (higher = seen more often)
}

export type MethodStatsMap = Record<LearningMethod, MethodStats>;

// ─── Shared flow state ───────────────────────────────────────────────────────

export interface TutorState {
  topic: string;
  questions: Question[];
  currentQuestion: Question | null;
  userInput: string;
  sessionCorrect: number;
  sessionTotal: number;
  methodStats: MethodStatsMap;
  difficulty: number; // Current session difficulty 1–5
  sessionMethod: LearningMethod | null;
  sessionLog: Array<{ method: LearningMethod; correct: boolean; ts: number }>;
}
