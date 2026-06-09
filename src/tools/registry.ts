import type { AgentTool, ToolMetadata } from "../types/tool.js";
import { mockTools } from "./definitions/mock-tools.js";

export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool>();

  constructor(tools: AgentTool[] = mockTools) {
    for (const tool of tools) {
      this.register(tool);
    }
  }

  register(tool: AgentTool): void {
    if (this.tools.has(tool.metadata.name)) {
      throw new Error(`Tool already registered: ${tool.metadata.name}`);
    }
    this.tools.set(tool.metadata.name, tool);
  }

  listAll(): AgentTool[] {
    return Array.from(this.tools.values());
  }

  listMetadata(): ToolMetadata[] {
    return this.listAll().map((tool) => tool.metadata);
  }

  getByName(name: string): AgentTool | undefined {
    return this.tools.get(name);
  }

  filterByDomain(domain: string): AgentTool[] {
    const normalized = domain.toLowerCase();
    return this.listAll().filter(
      (tool) => tool.metadata.domain.toLowerCase() === normalized,
    );
  }

  getMetadataByDomain(domain: string): ToolMetadata[] {
    return this.filterByDomain(domain).map((tool) => tool.metadata);
  }
}

export function createDefaultRegistry(): ToolRegistry {
  return new ToolRegistry(mockTools);
}
