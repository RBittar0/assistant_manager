import { config } from "dotenv";
import { z } from "zod";

config();

const envSchema = z.object({
  DIONISIO_API_BASE_URL: z
    .string()
    .url()
    .default("https://dionisio-crm.web.app/api/case-mock"),
  DIONISIO_API_KEY: z.string().min(1, "DIONISIO_API_KEY is required"),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().optional(),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }

  return result.data;
}
