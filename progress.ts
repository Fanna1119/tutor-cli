import { readFileSync, writeFileSync, existsSync } from "fs";
import type { Question, LearningMethod, MethodStatsMap } from "./state.ts";
import { ALL_METHODS } from "./state.ts";

const PROGRESS_FILE = "progress.json";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TopicProgress {
  methodStats: MethodStatsMap;
  difficulty: number;
  cards: Question[];
}

type ProgressStore = Record<string, TopicProgress>;

// ─── Store helpers ────────────────────────────────────────────────────────────

function loadStore(): ProgressStore {
  if (!existsSync(PROGRESS_FILE)) return {};
  try {
    return JSON.parse(readFileSync(PROGRESS_FILE, "utf-8")) as ProgressStore;
  } catch {
    return {};
  }
}

function saveStore(store: ProgressStore): void {
  writeFileSync(PROGRESS_FILE, JSON.stringify(store, null, 2), "utf-8");
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Load saved progress for a topic, or return null if none exists. */
export function loadProgress(topic: string): TopicProgress | null {
  return loadStore()[topic] ?? null;
}

/** Persist progress for a topic. */
export function saveProgress(topic: string, progress: TopicProgress): void {
  const store = loadStore();
  store[topic] = progress;
  saveStore(store);
}

/** Build a fresh MethodStatsMap with uniform weights. */
export function defaultMethodStats(): MethodStatsMap {
  const stats = {} as MethodStatsMap;
  for (const m of ALL_METHODS as LearningMethod[]) {
    stats[m] = { attempts: 0, correct: 0, weight: 1 };
  }
  return stats;
}

// ─── SM-2 spaced-repetition ────────────────────────────────────────────────

/**
 * Update a card's SM-2 fields after a review.
 * grade: 0–5 where 0–2 = failed, 3–5 = passed (5 = perfect recall)
 */
export function updateCard(q: Question, grade: number): void {
  if (grade < 3) {
    // Failed – reset interval, leave ease factor roughly the same
    q.interval = 1;
  } else {
    if (q.reviewCount === 0) {
      q.interval = 1;
    } else if (q.reviewCount === 1) {
      q.interval = 6;
    } else {
      q.interval = Math.round(q.interval * q.easeFactor);
    }
    q.easeFactor = Math.max(
      1.3,
      q.easeFactor + 0.1 - (5 - grade) * (0.08 + (5 - grade) * 0.02),
    );
  }
  q.reviewCount += 1;
  q.due = Date.now() + q.interval * 24 * 60 * 60 * 1000;
}

/**
 * Return the card most due for review from the pool.
 * Prefers cards whose due timestamp has passed; among those picks the
 * lowest easeFactor (hardest/least familiar) first.
 * Falls back to the soonest upcoming card if nothing is overdue.
 */
export function pickDueCard(
  questions: Question[],
  type?: LearningMethod,
): Question | null {
  const pool = type ? questions.filter((q) => q.type === type) : questions;
  if (pool.length === 0) return null;

  const now = Date.now();
  const overdue = pool.filter((q) => q.due <= now);

  if (overdue.length > 0) {
    overdue.sort((a, b) => a.easeFactor - b.easeFactor);
    return overdue[0] ?? null;
  }

  // Nothing overdue – return the one due soonest
  const sorted = [...pool].sort((a, b) => a.due - b.due);
  return sorted[0] ?? null;
}
