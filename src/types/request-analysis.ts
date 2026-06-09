export type RequestAnalysisStatus =
  | "ready"
  | "needs_clarification"
  | "not_supported"
  | "requires_confirmation";

export interface RequestAnalysisInput {
  userPrompt: string;
  availableTools: import("./tool.js").ToolMetadata[];
}

export interface RequestAnalysisResult {
  status: RequestAnalysisStatus;
  intent: string;
  ambiguityReasons: string[];
  missingInformation: string[];
  relevantTools: string[];
  destructiveOperations: string[];
  clarificationQuestion?: string;
  refusalReason?: string;
}
