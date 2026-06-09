import { DionisioClient } from "../src/api/dionisio-client.js";
import { StoreService } from "../src/api/services/store/store.service.js";
import { loadEnv } from "../src/utils/env.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const client = new DionisioClient({
    baseUrl: env.DIONISIO_API_BASE_URL,
    apiKey: env.DIONISIO_API_KEY,
  });
  const store = new StoreService(client);

  const resource = process.argv[2] ?? "get";
  const handlers: Record<string, () => Promise<unknown>> = {
    get: () => store.get({}),
    hours: () => store.getHours({}),
    members: () => store.members({}),
    features: () => store.features({}),
  };

  const handler = handlers[resource];
  if (!handler) {
    console.error(
      `Recurso desconhecido: ${resource}. Use: get | hours | members | features`,
    );
    process.exit(1);
  }

  const data = await handler();
  console.log(JSON.stringify(data, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
