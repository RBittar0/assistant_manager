import { DionisioClient } from "../src/api/dionisio-client.js";
import { loadEnv } from "../src/utils/env.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const client = new DionisioClient({
    baseUrl: env.DIONISIO_API_BASE_URL,
    apiKey: env.DIONISIO_API_KEY,
  });

  console.log(`Reiniciando banco em ${env.DIONISIO_API_BASE_URL}/reset ...`);

  const result = await client.post<unknown>("/reset");

  console.log("Banco reiniciado com sucesso.");
  if (result !== undefined && result !== null && result !== "") {
    console.log(JSON.stringify(result, null, 2));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
