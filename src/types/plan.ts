export interface PlanStep {
  id: string;
  toolName: string;
  description: string;
  parameters: Record<string, unknown>;
  parameterBindings?: Record<string, string>;
  dependsOn: string[];
  requiresConfirmation: boolean;
}

export interface Plan {
  intent: string;
  steps: PlanStep[];
  risks: string[];
  confirmationsRequired: string[];
}

export type PlanResultStatus =
  | "planned"
  | "needs_clarification"
  | "not_supported";

export interface PlanResult {
  status: PlanResultStatus;
  intent: string;
  plan?: Plan;
  ambiguityReasons: string[];
  missingInformation: string[];
  clarificationQuestion?: string;
  refusalReason?: string;
}
