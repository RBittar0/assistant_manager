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
