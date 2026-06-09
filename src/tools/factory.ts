import type { z } from "zod";
import { DionisioApiError } from "../api/dionisio-client.js";
import type { AgentTool, ToolExecutionResult } from "../types/tool.js";
import { enrichToolMetadata } from "./enrich-metadata.js";

export interface ApiToolConfig<TInput> {
  operationId: string;
  description: string;
  domain: string;
  destructive: boolean;
  inputSchema: z.ZodType<TInput>;
  handler: (input: TInput) => Promise<unknown>;
}

export function createApiTool<TInput>(
  config: ApiToolConfig<TInput>,
): AgentTool<TInput, unknown> {
  const base = {
    metadata: {
      name: config.operationId,
      description: config.description,
      domain: config.domain,
      destructive: config.destructive,
      requiredConfirmation: config.destructive,
      inputFields: [],
      outputFields: [],
      outputSummary: "",
    },
    inputSchema: config.inputSchema,
    execute: async (input: TInput): Promise<ToolExecutionResult> => {
      try {
        const data = await config.handler(input);
        return { success: true, data };
      } catch (error) {
        if (error instanceof DionisioApiError) {
          const detail =
            typeof error.body === "object" && error.body !== null
              ? JSON.stringify(error.body)
              : String(error.body ?? "");
          return {
            success: false,
            error: `${error.message}${detail ? ` — ${detail}` : ""}`,
          };
        }

        return {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    },
  };

  return {
    ...base,
    metadata: enrichToolMetadata(base as AgentTool),
  };
}
