import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");
const spec = JSON.parse(
  fs.readFileSync(path.join(ROOT, "docs/openapi.json"), "utf8"),
);

const TAG_TO_DOMAIN = {
  Clientes: "clientes",
  Reservas: "reservas",
  Pedidos: "pedidos",
  Cupons: "cupons",
  "Promoções": "promocoes",
  Delivery: "delivery",
  iFood: "ifood",
  Loja: "loja",
  Analytics: "analytics",
};

const PREFIX_TO_SERVICE = {
  clients: "Clients",
  reservations: "Reservations",
  orders: "Orders",
  coupons: "Coupons",
  promotions: "Promotions",
  delivery: "Delivery",
  ifood: "Ifood",
  store: "Store",
  analytics: "Analytics",
};

function getBodyFields(op) {
  const schema = op.requestBody?.content?.["application/json"]?.schema;
  if (!schema?.properties) return [];
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).map(([name, prop]) => ({
    name,
    in: "body",
    required: required.has(name),
    schema: prop,
  }));
}

function collectOperations() {
  const ops = [];
  for (const [fullPath, pathItem] of Object.entries(spec.paths)) {
    for (const method of ["get", "post", "put", "patch", "delete"]) {
      const op = pathItem[method];
      if (!op) continue;

      const params = [...(op.parameters ?? []), ...getBodyFields(op)].map(
        (p) => ({
          name: p.name,
          in: p.in,
          required: p.required === true,
          schema: p.schema ?? {},
        }),
      );

      const [prefix] = op.operationId.split(".");
      ops.push({
        operationId: op.operationId,
        method: method.toUpperCase(),
        path: fullPath.replace("/api/case-mock", ""),
        tag: op.tags[0],
        domain: TAG_TO_DOMAIN[op.tags[0]],
        prefix,
        methodName: op.operationId.split(".")[1],
        destructive: op["x-destructive"] === true,
        summary: op.summary?.replace(/^⚠️\s*/, "") ?? op.operationId,
        params,
        hasBody: params.some((p) => p.in === "body"),
      });
    }
  }
  return ops;
}

function zodType(param) {
  const s = param.schema;
  if (s.enum) {
    const values = s.enum.map((v) => JSON.stringify(v)).join(", ");
    const base = `z.enum([${values}])`;
    return param.required ? base : `${base}.optional()`;
  }
  if (s.type === "integer" || s.type === "number") {
    const base = "z.number()";
    return param.required ? base : `${base}.optional()`;
  }
  if (s.type === "boolean") {
    const base = "z.boolean()";
    return param.required ? base : `${base}.optional()`;
  }
  const base = "z.string()";
  return param.required ? base : `${base}.optional()`;
}

function groupByPrefix(ops) {
  const groups = new Map();
  for (const op of ops) {
    if (!groups.has(op.prefix)) groups.set(op.prefix, []);
    groups.get(op.prefix).push(op);
  }
  return groups;
}

function generateServiceFile(prefix, ops) {
  const serviceName = `${PREFIX_TO_SERVICE[prefix]}Service`;
  const fileName = `${prefix}.service.ts`;
  const dirName = prefix === "store" ? "store" : prefix;

  const methods = ops
    .map((op) => {
      const pathKeys = op.params
        .filter((p) => p.in === "path")
        .map((p) => p.name);
      const queryKeys = op.params
        .filter((p) => p.in === "query")
        .map((p) => p.name);
      const inputType = `${op.methodName}Input`;
      const hasBody = op.params.some((p) => p.in === "body");

      const urlCall = `buildUrl(${JSON.stringify(op.path)}, { path, query })`;
      const bodyArg = `Object.keys(body).length ? body : undefined`;
      let call;
      if (op.method === "GET") {
        call = `return this.client.get(${urlCall});`;
      } else if (op.method === "DELETE") {
        call = hasBody
          ? `return this.client.delete(${urlCall}, ${bodyArg});`
          : `return this.client.delete(${urlCall});`;
      } else if (op.method === "POST") {
        call = `return this.client.post(${urlCall}, ${bodyArg});`;
      } else if (op.method === "PUT") {
        call = `return this.client.put(${urlCall}, ${bodyArg});`;
      } else if (op.method === "PATCH") {
        call = `return this.client.patch(${urlCall}, ${bodyArg});`;
      } else {
        call = `throw new Error("Unsupported method");`;
      }

      const schemaFields = op.params.map(
        (p) => `  ${p.name}: ${zodType(p)},`,
      );
      const schema =
        schemaFields.length > 0
          ? `const ${op.methodName}Schema = z.object({\n${schemaFields.join("\n")}\n});`
          : `const ${op.methodName}Schema = z.object({});`;

      return `${schema}
export type ${inputType} = z.infer<typeof ${op.methodName}Schema>;

  async ${op.methodName}(input: ${inputType}): Promise<unknown> {
    const { path, query, body } = splitInput(
      input as Record<string, unknown>,
      ${JSON.stringify(pathKeys)},
      ${JSON.stringify(queryKeys)},
    );
    ${call}
  }`;
    })
    .join("\n\n");

  return `import { z } from "zod";
import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";

export class ${serviceName} {
  constructor(private readonly client: DionisioClient) {}

${methods}
}
`;
}

function generateToolsFile(prefix, ops) {
  const serviceName = `${PREFIX_TO_SERVICE[prefix]}Service`;
  const domain = ops[0].domain;
  const creatorName = `create${PREFIX_TO_SERVICE[prefix]}Tools`;

  const tools = ops
    .map((op) => {
      return `    createApiTool({
      operationId: ${JSON.stringify(op.operationId)},
      description: ${JSON.stringify(op.summary)},
      domain: ${JSON.stringify(domain)},
      destructive: ${op.destructive},
      inputSchema: service.${op.methodName}Schema ?? (() => {
        throw new Error("schema export missing");
      })(),
      handler: (input) => service.${op.methodName}(input),
    })`;
    })
    .join(",\n");

  // Export schemas from service - need to export schemas from service file
  // Better: import schemas separately or duplicate zod in tools
  // Simpler: tools file imports service and uses inline schema rebuild

  // Fix: export schemas from service and import in tools
  return `import type { ${serviceName} } from "../../../api/services/${prefix}/${prefix}.service.js";
import * as schemas from "../../../api/services/${prefix}/${prefix}.schemas.js";
import { createApiTool } from "../../factory.js";
import type { AgentTool } from "../../../types/tool.js";

export function ${creatorName}(service: ${serviceName}): AgentTool[] {
  return [
${ops
  .map(
    (op) => `    createApiTool({
      operationId: ${JSON.stringify(op.operationId)},
      description: ${JSON.stringify(op.summary)},
      domain: ${JSON.stringify(domain)},
      destructive: ${op.destructive},
      inputSchema: schemas.${op.methodName}Schema,
      handler: (input) => service.${op.methodName}(input),
    })`,
  )
  .join(",\n")}
  ] as AgentTool[];
}
`;
}

function generateSchemasFile(prefix, ops) {
  const schemas = ops
    .map((op) => {
      const schemaFields = op.params.map(
        (p) => `  ${p.name}: ${zodType(p)},`,
      );
      if (schemaFields.length === 0) {
        return `export const ${op.methodName}Schema = z.object({});`;
      }
      return `export const ${op.methodName}Schema = z.object({\n${schemaFields.join("\n")}\n});`;
    })
    .join("\n\n");

  return `import { z } from "zod";

${schemas}
`;
}

function generateServiceWithSchemas(prefix, ops) {
  const serviceName = `${PREFIX_TO_SERVICE[prefix]}Service`;
  const methods = ops
    .map((op) => {
      const pathKeys = op.params
        .filter((p) => p.in === "path")
        .map((p) => p.name);
      const queryKeys = op.params
        .filter((p) => p.in === "query")
        .map((p) => p.name);
      const inputType = `${op.methodName}Input`;
      const hasBody = op.params.some((p) => p.in === "body");
      const urlCall = `buildUrl(${JSON.stringify(op.path)}, { path, query })`;

      const bodyArg = `Object.keys(body).length ? body : undefined`;
      let call;
      if (op.method === "GET") call = `return this.client.get(${urlCall});`;
      else if (op.method === "DELETE")
        call = `return this.client.delete(${urlCall}${hasBody ? `, ${bodyArg}` : ""});`;
      else if (op.method === "POST")
        call = `return this.client.post(${urlCall}, ${bodyArg});`;
      else if (op.method === "PUT")
        call = `return this.client.put(${urlCall}, ${bodyArg});`;
      else if (op.method === "PATCH")
        call = `return this.client.patch(${urlCall}, ${bodyArg});`;
      else call = `throw new Error("Unsupported HTTP method");`;

      const usesBody =
        hasBody || op.method === "POST" || op.method === "PUT" || op.method === "PATCH";
      const destructure = usesBody
        ? "const { path, query, body }"
        : "const { path, query }";

      return `  async ${op.methodName}(input: ${inputType}): Promise<unknown> {
    ${destructure} = splitInput(
      input as Record<string, unknown>,
      ${JSON.stringify(pathKeys)},
      ${JSON.stringify(queryKeys)},
    );
    ${call}
  }`;
    })
    .join("\n\n");

  const schemaImports = ops
    .map((op) => {
      const inputType = `${op.methodName}Input`;
      return `import { ${op.methodName}Schema, type ${inputType} } from "./${prefix}.schemas.js";`;
    })
    .join("\n");

  // Actually export types from schemas file
  const typeExports = ops
    .map((op) => {
      return `export type ${op.methodName}Input = z.infer<typeof ${op.methodName}Schema>;`;
    })
    .join("\n");

  const schemasContent = `import { z } from "zod";

${ops
  .map((op) => {
    const schemaFields = op.params.map(
      (p) => `  ${p.name}: ${zodType(p)},`,
    );
    if (schemaFields.length === 0) {
      return `export const ${op.methodName}Schema = z.object({});`;
    }
    return `export const ${op.methodName}Schema = z.object({\n${schemaFields.join("\n")}\n});`;
  })
  .join("\n\n")}

${typeExports.replace(/z\.infer<typeof (\w+)>/g, (_, s) => `z.infer<typeof ${s}>`)}
`;

  // Fix type exports in schemas
  const schemasFinal = `import { z } from "zod";

${ops
  .map((op) => {
    const schemaFields = op.params.map(
      (p) => `  ${p.name}: ${zodType(p)},`,
    );
    if (schemaFields.length === 0) {
      return `export const ${op.methodName}Schema = z.object({});`;
    }
    return `export const ${op.methodName}Schema = z.object({\n${schemaFields.join("\n")}\n});`;
  })
  .join("\n\n")}

${ops.map((op) => `export type ${op.methodName}Input = z.infer<typeof ${op.methodName}Schema>;`).join("\n")}
`;

  const serviceContent = `import type { DionisioClient } from "../../dionisio-client.js";
import { buildUrl, splitInput } from "../http-helpers.js";
${ops.map((op) => `import type { ${op.methodName}Input } from "./${prefix}.schemas.js";`).join("\n")}

export class ${serviceName} {
  constructor(private readonly client: DionisioClient) {}

${methods}
}
`;

  return { schemasFinal, serviceContent };
}

// Main generation
const ops = collectOperations();
const groups = groupByPrefix(ops);

const serviceImports = [];
const serviceProps = [];
const toolImports = [];
const toolCreators = [];

for (const [prefix, prefixOps] of groups) {
  const { schemasFinal, serviceContent } = generateServiceWithSchemas(
    prefix,
    prefixOps,
  );
  const serviceDir = path.join(ROOT, "src/api/services", prefix);
  const toolsDir = path.join(ROOT, "src/tools/definitions", prefix);
  fs.mkdirSync(serviceDir, { recursive: true });
  fs.mkdirSync(toolsDir, { recursive: true });

  fs.writeFileSync(path.join(serviceDir, `${prefix}.schemas.ts`), schemasFinal);
  fs.writeFileSync(
    path.join(serviceDir, `${prefix}.service.ts`),
    serviceContent,
  );
  fs.writeFileSync(
    path.join(toolsDir, `${prefix}.tools.ts`),
    generateToolsFile(prefix, prefixOps),
  );

  const svc = PREFIX_TO_SERVICE[prefix];
  serviceImports.push(
    `import { ${svc}Service } from "./${prefix}/${prefix}.service.js";`,
  );
  serviceProps.push(`  readonly ${prefix}: ${svc}Service;`);
  toolImports.push(
    `import { create${svc}Tools } from "../definitions/${prefix}/${prefix}.tools.js";`,
  );
  toolCreators.push(`  ...create${svc}Tools(services.${prefix}),`);
}

const servicesIndex = `import type { DionisioClient } from "../dionisio-client.js";
${serviceImports.join("\n")}

export class DionisioServices {
${serviceProps.join("\n")}

  constructor(client: DionisioClient) {
${[...groups.keys()]
  .map((prefix) => `    this.${prefix} = new ${PREFIX_TO_SERVICE[prefix]}Service(client);`)
  .join("\n")}
  }
}
`;

const toolsIndex = `import type { AgentTool } from "../../types/tool.js";
import type { DionisioServices } from "../../api/services/index.js";
${toolImports.join("\n")}

export function createAllTools(services: DionisioServices): AgentTool[] {
  return [
${toolCreators.join("\n")}
  ];
}
`;

fs.writeFileSync(path.join(ROOT, "src/api/services/index.ts"), servicesIndex);
fs.writeFileSync(path.join(ROOT, "src/tools/definitions/index.ts"), toolsIndex);

console.log(`Generated ${ops.length} operations across ${groups.size} domains`);
