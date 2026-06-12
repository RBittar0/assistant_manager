export const EXIT_COMMANDS = new Set([
  "sair",
  "exit",
  "quit",
  "/sair",
  "/exit",
  "/quit",
]);

export function isExitCommand(text: string): boolean {
  return EXIT_COMMANDS.has(text.trim().toLowerCase());
}
