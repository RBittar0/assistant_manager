import fs from "node:fs";
import path from "node:path";

const LOG_DIR = path.join(process.cwd(), ".dionisio");
const LOG_FILE = path.join(LOG_DIR, "agent.log");

export function getAgentLogPath(): string {
  return LOG_FILE;
}

export function initAgentLogSession(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  const banner = `\n${"=".repeat(60)}\nSessão chat iniciada ${new Date().toISOString()}\n${"=".repeat(60)}\n`;
  fs.appendFileSync(LOG_FILE, banner, "utf8");
}

export function writeAgentLog(line: string): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.appendFileSync(LOG_FILE, `${line}\n`, "utf8");
}

export function writeAgentLogBlock(...lines: string[]): void {
  for (const line of lines) {
    writeAgentLog(line);
  }
}

/**
 * Exibe o arquivo de log em tempo real (para o segundo terminal).
 */
export function watchAgentLog(): void {
  fs.mkdirSync(LOG_DIR, { recursive: true });

  if (!fs.existsSync(LOG_FILE)) {
    fs.writeFileSync(LOG_FILE, "", "utf8");
  }

  console.log(`Acompanhando ${LOG_FILE}`);
  console.log("Aguardando eventos do chat... (Ctrl+C para sair)\n");

  let position = fs.statSync(LOG_FILE).size;
  const printFrom = (start: number) => {
    const stat = fs.statSync(LOG_FILE);
    if (stat.size <= start) return;
    const chunk = fs.readFileSync(LOG_FILE, "utf8").slice(start);
    process.stdout.write(chunk);
    position = stat.size;
  };

  printFrom(0);

  setInterval(() => {
    try {
      printFrom(position);
    } catch {
      // arquivo recriado ou indisponível momentaneamente
    }
  }, 150);
}
