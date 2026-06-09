import type { z } from "zod";

export interface ToolMetadata {
  name: string;
  description: string;
  domain: string;
  destructive: boolean;
  requiredConfirmation: boolean;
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
}
