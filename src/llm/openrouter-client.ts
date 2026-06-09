import { z } from "zod";
import { normalizeLlmObject } from "./normalize-llm-json.js";
import { logger } from "../utils/logger.js";

export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  baseUrl?: string;
  timeoutMs?: number;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenRouterResponse<T> {
  content: string;
  parsed: T;
}

export class OpenRouterClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: OpenRouterConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model;
    this.baseUrl = config.baseUrl ?? "https://openrouter.ai/api/v1";
    this.timeoutMs = config.timeoutMs ?? 60_000;
  }

  isConfigured(): boolean {
    return (
      this.apiKey.length > 0 &&
      this.apiKey !== "replace-me" &&
      this.model.length > 0 &&
      this.model !== "replace-me"
    );
  }

  async chat(messages: ChatMessage[]): Promise<string> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/dionisio-assistant",
          "X-Title": "Dionisio Assistant",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          temperature: 0.2,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `OpenRouter request failed (${response.status}): ${body}`,
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };

      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("OpenRouter returned an empty response");
      }

      return content;
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(
          `OpenRouter request timed out after ${this.timeoutMs}ms`,
        );
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async chatStructured<T>(
    messages: ChatMessage[],
    schema: z.ZodType<T>,
  ): Promise<OpenRouterResponse<T>> {
    const systemMessage: ChatMessage = {
      role: "system",
      content:
        "Responda exclusivamente com JSON válido, sem markdown ou texto adicional.",
    };

    const content = await this.chat([systemMessage, ...messages]);
    logger.debug("OpenRouter structured response", { content });

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonText = jsonMatch ? jsonMatch[0] : content;

    const raw = JSON.parse(jsonText) as Record<string, unknown>;
    const parsed = schema.parse(normalizeLlmObject(raw));
    return { content, parsed };
  }
}
