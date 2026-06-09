import type { ToolMetadata } from "../types/tool.js";

export function findDestructiveTools(
  toolNames: string[],
  availableTools: ToolMetadata[],
): string[] {
  const toolMap = new Map(availableTools.map((tool) => [tool.name, tool]));

  return toolNames.filter((name) => {
    const tool = toolMap.get(name);
    return tool?.destructive === true || tool?.requiredConfirmation === true;
  });
}

export function requiresExplicitConfirmation(
  destructiveOperations: string[],
): boolean {
  return destructiveOperations.length > 0;
}
