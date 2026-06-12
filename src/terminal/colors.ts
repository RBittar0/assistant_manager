import { stdout } from "node:process";

const RESET = "\x1b[0m";
const CYAN = "\x1b[36m";
const MAGENTA = "\x1b[35m";
const BOLD = "\x1b[1m";

const useColor = stdout.isTTY || process.env.FORCE_COLOR === "1";

function paint(code: string, text: string): string {
  if (!useColor) return text;
  return `${code}${text}${RESET}`;
}

export function clearPreviousLine(): void {
  if (!stdout.isTTY) return;
  stdout.write("\x1b[1A\x1b[2K");
}

export const chatColors = {
  userLabel: () => paint(BOLD + CYAN, "user:"),
  assistantLabel: () => paint(BOLD + MAGENTA, "assistant_manager:"),
  userPrompt: () => (useColor ? `${BOLD}${CYAN}user:${RESET} ` : "user: "),
};
