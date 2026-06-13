import { writeAgentLog } from "./agent-log.js";

type LogLevel = "debug" | "info" | "warn" | "error";
export type LogSink = "console" | "file" | "silent";

let sink: LogSink = "console";

export function setLogSink(value: LogSink): void {
  sink = value;
}

function formatLine(level: LogLevel, message: string, data?: unknown): string {
  const timestamp = new Date().toISOString();
  const prefix = `[${timestamp}] [${level.toUpperCase()}]`;

  if (data !== undefined) {
    return `${prefix} ${message} ${JSON.stringify(data, null, 2)}`;
  }
  return `${prefix} ${message}`;
}

function log(level: LogLevel, message: string, data?: unknown): void {
  const line = formatLine(level, message, data);

  if (sink === "file") {
    writeAgentLog(line);
    return;
  }

  console.log(line);
}

export const logger = {
  debug: (message: string, data?: unknown) => log("debug", message, data),
  info: (message: string, data?: unknown) => log("info", message, data),
  warn: (message: string, data?: unknown) => log("warn", message, data),
  error: (message: string, data?: unknown) => log("error", message, data),
};
