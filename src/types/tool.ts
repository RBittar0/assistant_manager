import type { z } from "zod";

export interface ToolField {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  enumValues?: string[];
}

export interface ToolMetadata {
  name: string;
  description: string;
  domain: string;
  destructive: boolean;
  requiredConfirmation: boolean;
  inputFields: ToolField[];
  outputFields: ToolField[];
  outputSummary: string;
}

export interface AgentTool<TInput = unknown, TOutput = unknown> {
  metadata: ToolMetadata;
  inputSchema: z.ZodType<TInput>;
  execute: (input: TInput) => Promise<ToolExecutionResult<TOutput>>;
}

export interface ToolExecutionResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  /** Step omitido (ex.: reagendamento sem reserva na origem). */
  skipped?: boolean;
}
