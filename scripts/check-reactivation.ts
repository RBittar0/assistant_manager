import { DionisioClient } from "../src/api/dionisio-client.js";
import { DionisioServices } from "../src/api/services/index.js";
import { loadEnv } from "../src/utils/env.js";

function asArray(data: unknown): unknown[] {
  return Array.isArray(data) ? data : [];
}

async function main(): Promise<void> {
  const env = loadEnv();
  const client = new DionisioClient({
    baseUrl: env.DIONISIO_API_BASE_URL,
    apiKey: env.DIONISIO_API_KEY,
  });
  const services = new DionisioServices(client);

  const groupsRaw = (await services.clients.listGroups({})) as {
    total?: number;
    items?: Array<{ id: string; name: string }>;
  };
  const reactivationGroups = (groupsRaw.items ?? []).filter((group) =>
    /reativ/i.test(group.name),
  );

  console.log(`Grupos no banco: ${groupsRaw.total ?? (groupsRaw.items?.length ?? 0)}`);
  for (const group of reactivationGroups) {
    console.log(`  -> ${group.id} ${group.name}`);
  }

  const couponsRaw = (await services.coupons.list({})) as {
    total?: number;
    items?: Array<{
      id: string;
      name: string;
      benefit?: { text?: string };
    }>;
  };
  const reactivationCoupons = (couponsRaw.items ?? []).filter((coupon) =>
    /reativ/i.test(coupon.name),
  );

  console.log(`Cupons no banco: ${couponsRaw.total ?? (couponsRaw.items?.length ?? 0)}`);
  for (const coupon of reactivationCoupons) {
    const discount = coupon.benefit?.text ?? "?";
    console.log(`  -> ${coupon.id} ${coupon.name} | desconto: ${discount}`);

    const instancesRaw = (await services.coupons.instances({
      id: coupon.id,
    })) as { total?: number; items?: unknown[] };
    const instanceCount =
      instancesRaw.total ?? asArray(instancesRaw.items).length;
    console.log(`     Instancias distribuidas: ${instanceCount}`);
  }

  if (reactivationCoupons.length === 0) {
    console.log("  (nenhum cupom de reativacao encontrado)");
  }

  const inactiveRaw = (await services.clients.inactive({ days: 60 })) as {
    total?: number;
  };
  console.log(`Inativos ha 60 dias (referencia): ${inactiveRaw.total ?? "?"}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
