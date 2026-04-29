import { readFileSync, writeFileSync, existsSync } from "fs";
import { callLlm } from "./callLlm.ts";
import { parseJsonOutput } from "flowneer/plugins/output";
import type { Question } from "./state.ts";

const QUESTIONS_FILE = "questions.json";

type QuestionStore = Record<string, Question[]>;

// ─── Store helpers ────────────────────────────────────────────────────────────

function loadStore(): QuestionStore {
  if (!existsSync(QUESTIONS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(QUESTIONS_FILE, "utf-8")) as QuestionStore;
  } catch {
    return {};
  }
}

function saveStore(store: QuestionStore): void {
  writeFileSync(QUESTIONS_FILE, JSON.stringify(store, null, 2), "utf-8");
}

// ─── Public API ───────────────────────────────────────────────────────────────

export function loadQuestions(topic: string): Question[] | null {
  return loadStore()[topic] ?? null;
}

export function saveQuestions(topic: string, questions: Question[]): void {
  const store = loadStore();
  store[topic] = questions;
  saveStore(store);
}

// ─── Generation ───────────────────────────────────────────────────────────────

export async function generateQuestions(
  topic: string,
  count = 21,
): Promise<Question[]> {
  const prompt = `You are an expert educational content creator.
Generate exactly ${count} study questions about: "${topic}"

Cover ALL 7 types (3 questions each):
  1. flashcard    – classic front/back card
  2. cloze        – fill-in-the-blank sentence
  3. qa           – open-ended question requiring a full explanation
  4. self_explain – a concept name the student must explain from memory
  5. quiz         – multiple-choice, true/false, or short-answer
  6. matching     – match terms to definitions (4–5 pairs per question)
  7. sequencing   – arrange steps/events in correct order (4–6 items)

Output a valid JSON array only. No markdown, no prose. Each element:

{
  "id": "q001",
  "type": "<flashcard|cloze|qa|self_explain|quiz|matching|sequencing>",
  "topic": "${topic}",
  "difficulty": <1–5>,

  // flashcard / qa / self_explain:
  "front": "<question or concept name>",
  "back": "<answer or ideal explanation>",

  // cloze:
  "clozeText": "<sentence with ___ for blank>",
  "clozeAnswer": "<word or phrase>",

  // quiz:
  "question": "<question text>",
  "quizType": "<mcq|tf|short>",
  "choices": ["Option A", "Option B", "Option C", "Option D"],  // mcq only
  "correctIndex": 0,            // mcq: 0-based index of correct choice
  "correctAnswer": "true",      // tf: "true"/"false"; short: expected answer

  // matching:
  "question": "<brief instruction e.g. Match each term to its definition>",
  "terms": ["Term1", "Term2", "Term3", "Term4"],
  "definitions": ["Def A", "Def B", "Def C", "Def D"],
  "correctPairs": [0, 1, 2, 3],  // definitions[correctPairs[i]] matches terms[i]

  // sequencing:
  "question": "<what to order, e.g. Order the steps of X>",
  "items": ["Step C", "Step A", "Step B"],  // shuffled display order
  "correctOrder": [1, 2, 0],               // items[correctOrder[pos]] is correct at position pos

  // SM-2 defaults (include on every item):
  "easeFactor": 2.5,
  "interval": 1,
  "due": 0,
  "reviewCount": 0
}

Vary difficulty: include questions at levels 1, 2, 3, 4, and 5.
Make the content genuinely educational and accurate.
Output ONLY the JSON array.`.trim();

  const raw = await callLlm(prompt);
  let questions: Question[];

  try {
    questions = parseJsonOutput<Question[]>(raw);
    if (!Array.isArray(questions)) throw new Error("not an array");
  } catch {
    // Fallback: try parsing the raw string directly
    questions = JSON.parse(raw) as Question[];
  }

  // Ensure SM-2 defaults on all cards
  for (const q of questions) {
    q.easeFactor = q.easeFactor ?? 2.5;
    q.interval = q.interval ?? 1;
    q.due = q.due ?? 0;
    q.reviewCount = q.reviewCount ?? 0;
  }

  return questions;
}
