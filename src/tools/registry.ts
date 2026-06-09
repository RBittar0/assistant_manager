import type { DionisioClient } from "../api/dionisio-client.js";
import { DionisioServices } from "../api/services/index.js";
import type { AgentTool, ToolMetadata } from "../types/tool.js";
import { enrichToolMetadata } from "./enrich-metadata.js";
import { createAllTools } from "./definitions/index.js";

export class ToolRegistry {
  private readonly tools = new Map<string, AgentTool>();

  constructor(tools: AgentTool[]) {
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
    return this.listAll().map((tool) => enrichToolMetadata(tool));
  }

  getEnrichedMetadataFor(names: string[]): ToolMetadata[] {
    return names
      .map((name) => this.tools.get(name))
      .filter((tool): tool is AgentTool => tool !== undefined)
      .map((tool) => enrichToolMetadata(tool));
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
    return this.filterByDomain(domain).map((tool) => enrichToolMetadata(tool));
  }
}

export function createDefaultRegistry(client: DionisioClient): ToolRegistry {
  const services = new DionisioServices(client);
  return new ToolRegistry(createAllTools(services));
}
