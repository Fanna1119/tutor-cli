import { createInterface } from "readline";

// ─── Singleton readline interface ─────────────────────────────────────────────

let _rl: ReturnType<typeof createInterface> | null = null;

function getRl(): ReturnType<typeof createInterface> {
  if (!_rl) {
    _rl = createInterface({ input: process.stdin, output: process.stdout });
    // Don't let the readline interface keep the process alive on its own
    _rl.once("SIGINT", () => process.exit(0));
  }
  return _rl;
}

/** Prompt the user and return their trimmed input. */
export function ask(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    getRl().question(prompt, (ans) => resolve(ans.trim()));
  });
}

/** Close the readline interface (call before process exit). */
export function closeRl(): void {
  _rl?.close();
  _rl = null;
}

// ─── Output helpers ───────────────────────────────────────────────────────────

/** Print a line to stdout. */
export function print(msg = ""): void {
  process.stdout.write(msg + "\n");
}

/** Print a horizontal rule. */
export function hr(char = "─", width = 60): void {
  print(char.repeat(width));
}

/** Clear the terminal. */
export function clear(): void {
  process.stdout.write("\x1Bc");
}
