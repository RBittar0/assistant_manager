import type { AgentTool, ToolMetadata } from "../types/tool.js";
import { getDescriptionOverride, getOutputSpec } from "./output-catalog.js";
import { extractFieldsFromSchema } from "./schema-introspection.js";

export function enrichToolMetadata(tool: AgentTool): ToolMetadata {
  const output = getOutputSpec(tool.metadata.name);
  const inputFields = extractFieldsFromSchema(tool.inputSchema);

  return {
    ...tool.metadata,
    description: getDescriptionOverride(
      tool.metadata.name,
      tool.metadata.description,
    ),
    inputFields,
    outputFields: output.fields,
    outputSummary: output.summary,
  };
}

export function formatToolForPlanner(metadata: ToolMetadata): string {
  const input = metadata.inputFields
    .map((field) => {
      const req = field.required ? "obrigatório" : "opcional";
      const desc = field.description ? ` — ${field.description}` : "";
      const en = field.enumValues?.length
        ? ` [${field.enumValues.join(", ")}]`
        : "";
      return `    - ${field.name}: ${field.type} (${req})${en}${desc}`;
    })
    .join("\n");

  const output = metadata.outputFields
    .map((field) => {
      const desc = field.description ? ` — ${field.description}` : "";
      return `    - ${field.name}: ${field.type}${desc}`;
    })
    .join("\n");

  return [
    `- ${metadata.name} [${metadata.domain}]`,
    `  descrição: ${metadata.description}`,
    `  destrutiva: ${metadata.destructive}`,
    `  input:`,
    input || "    (sem parâmetros)",
    `  output (${metadata.outputSummary}):`,
    output || "    (objeto da API)",
  ].join("\n");
}
