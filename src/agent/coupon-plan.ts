import type { Plan, PlanResult, PlanStep } from "../types/plan.js";
import type { ToolMetadata } from "../types/tool.js";
import {
  extractCouponDiscountHintFromPrompt,
  extractCouponNameFromPrompt,
  extractInactiveDaysFromPrompt,
  normalizeCouponListStatus,
  promptAsksClientsWithCoupon,
  promptAsksCouponInstances,
  promptAsksInactiveCoupons,
  promptAsksReactivationCampaign,
  promptAsksVipGroupCouponDistribution,
  resolveCouponIdBinding,
} from "../utils/coupon-reference.js";
import {
  buildGroupIdBinding,
  extractTargetGroupHintFromPrompt,
} from "../utils/group-reference.js";

const COUPON_ID_TOOLS = new Set([
  "coupons.deactivate",
  "coupons.instances",
  "coupons.get",
  "coupons.update",
  "coupons.analytics",
  "coupons.assignGroup",
  "coupons.assignClient",
  "coupons.assignInstance",
]);

function mentionsClients(userPrompt: string): boolean {
  return /\bcliente?s?\b/i.test(userPrompt);
}

function stripEmptyParameters(
  parameters: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(parameters).filter(
      ([, value]) => value !== "" && value !== null && value !== undefined,
    ),
  );
}

function applyIdBindingToStep(
  step: PlanStep,
  listStepId: string,
  idBinding: string,
): PlanStep {
  return {
    ...step,
    parameters: stripEmptyParameters(
      Object.fromEntries(
        Object.entries(step.parameters).filter(([key]) => key !== "id"),
      ),
    ),
    parameterBindings: {
      ...step.parameterBindings,
      id: idBinding,
    },
    dependsOn: [...new Set([...step.dependsOn, listStepId])],
  };
}

function applyCreateCouponIdBindingToStep(
  step: PlanStep,
  createStepId: string,
): PlanStep {
  return {
    ...step,
    parameters: stripEmptyParameters(
      Object.fromEntries(
        Object.entries(step.parameters).filter(([key]) => key !== "id"),
      ),
    ),
    parameterBindings: {
      ...step.parameterBindings,
      id: `{{steps.${createStepId}.data.id}}`,
    },
    dependsOn: [...new Set([...step.dependsOn, createStepId])],
  };
}

/** clients.listGroups não aceita parâmetros — remove bindings inválidos do LLM. */
function sanitizeListGroupsStep(step: PlanStep): PlanStep {
  if (step.toolName !== "clients.listGroups") return step;

  const bindings = { ...step.parameterBindings };
  delete bindings.id;
  delete bindings.groupId;

  return {
    ...step,
    parameters: {},
    parameterBindings:
      Object.keys(bindings).length > 0 ? bindings : undefined,
  };
}

/**
 * Ajusta plano para resolver cupom por nome ou desconto via coupons.list + binding.
 */
export function applyCouponNameFromPrompt(
  plan: Plan,
  userPrompt: string,
): Plan {
  const couponName = extractCouponNameFromPrompt(userPrompt);
  const idBindingPreview = resolveCouponIdBinding("list-coupons", userPrompt);

  let steps = plan.steps.map((step) => {
    if (step.toolName === "coupons.list") {
      const parameters = normalizeCouponListStatus(step.parameters);

      // Busca inativos: lista todos (sem filtro) para não perder cupons fora do filtro da API
      if (promptAsksInactiveCoupons(userPrompt)) {
        delete parameters.status;
      }

      return { ...step, parameters };
    }
    return step;
  });

  if (promptAsksInactiveCoupons(userPrompt)) {
    steps = steps.filter(
      (step) =>
        step.toolName !== "coupons.instances" ||
        !/\binst[aâ]ncias?\b/i.test(step.description),
    );
  }

  const createIndex = steps.findIndex(
    (step) => step.toolName === "coupons.create",
  );
  const hasCreate = createIndex !== -1;
  const discountHint = extractCouponDiscountHintFromPrompt(userPrompt);

  if (hasCreate) {
    const createStep = steps[createIndex]!;
    steps[createIndex] = {
      ...createStep,
      parameters: {
        ...createStep.parameters,
        ...(couponName ? { name: couponName } : {}),
        ...(discountHint ? { benefitText: discountHint } : {}),
        type: createStep.parameters.type ?? "singleCode",
      },
    };

    const createStepId = steps[createIndex]!.id;
    steps = steps
      .filter((step) => step.toolName !== "coupons.list")
      .map((step) => {
        if (step.toolName === "coupons.assignGroup") {
          return applyCreateCouponIdBindingToStep(step, createStepId);
        }
        return sanitizeListGroupsStep(step);
      });

    return { ...plan, steps };
  }

  const actionIndexes = steps
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => COUPON_ID_TOOLS.has(step.toolName));

  const hasInstances = actionIndexes.some(
    ({ step }) => step.toolName === "coupons.instances",
  );

  if (actionIndexes.length === 0) {
    return { ...plan, steps: steps.map(sanitizeListGroupsStep) };
  }

  if (!idBindingPreview) {
    return { ...plan, steps: steps.map(sanitizeListGroupsStep) };
  }

  let listStep = steps.find((step) => step.toolName === "coupons.list");
  let listStepId = listStep?.id;

  if (!listStep) {
    listStepId = "list-coupons";
    listStep = {
      id: listStepId,
      toolName: "coupons.list",
      description: "Listar cupons para localizar o cupom citado",
      parameters: {},
      dependsOn: [],
      requiresConfirmation: false,
    };
    steps = [listStep, ...steps];
  }

  const idBinding = resolveCouponIdBinding(listStepId!, userPrompt)!;

  for (const { index } of actionIndexes) {
    steps[index] = applyIdBindingToStep(steps[index]!, listStepId!, idBinding);
  }

  if (hasInstances && mentionsClients(userPrompt)) {
    const hasClientList = steps.some((step) => step.toolName === "clients.list");
    if (!hasClientList) {
      const instancesStep = steps.find(
        (step) => step.toolName === "coupons.instances",
      );
      steps.push({
        id: "list-clients",
        toolName: "clients.list",
        description: "Listar clientes para identificar quem recebeu o cupom",
        parameters: {},
        dependsOn: instancesStep ? [instancesStep.id] : [],
        requiresConfirmation: false,
      });
    }
  }

  return { ...plan, steps: steps.map(sanitizeListGroupsStep) };
}

/**
 * Cupom novo + distribuição para grupo existente: listGroups → create → assignGroup.
 */
export function applyVipGroupCouponPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksVipGroupCouponDistribution(userPrompt)) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (
    !toolNames.has("clients.listGroups") ||
    !toolNames.has("coupons.create") ||
    !toolNames.has("coupons.assignGroup")
  ) {
    return result;
  }

  const groupHint = extractTargetGroupHintFromPrompt(userPrompt) ?? "VIP";
  const couponName =
    extractCouponNameFromPrompt(userPrompt) ?? `Grupo${groupHint}`;
  const discount = extractCouponDiscountHintFromPrompt(userPrompt) ?? "20%";

  const plan: Plan = {
    intent: `Criar cupom ${couponName} e distribuir para grupo ${groupHint}`,
    steps: [
      {
        id: "list-groups",
        toolName: "clients.listGroups",
        description: `Listar grupos para localizar o grupo ${groupHint}`,
        parameters: {},
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "create-coupon",
        toolName: "coupons.create",
        description: `Criar cupom ${discount} chamado ${couponName}`,
        parameters: {
          name: couponName,
          benefitText: discount,
          type: "singleCode",
        },
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "assign-coupon",
        toolName: "coupons.assignGroup",
        description: `Distribuir cupom para o grupo ${groupHint}`,
        parameters: {},
        parameterBindings: {
          id: "{{steps.create-coupon.data.id}}",
          groupId: buildGroupIdBinding("list-groups", groupHint),
        },
        dependsOn: ["create-coupon", "list-groups"],
        requiresConfirmation: false,
      },
    ],
    risks: [],
    confirmationsRequired: [],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}

/**
 * Lista instâncias de cupom citado por nome: coupons.list → coupons.instances.
 * Se o pedido cita clientes, inclui clients.list para resolver nomes.
 */
export function applyCouponInstancesPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (promptAsksVipGroupCouponDistribution(userPrompt)) {
    return result;
  }

  const asksInstances = promptAsksCouponInstances(userPrompt);
  const asksClientsWithCoupon = promptAsksClientsWithCoupon(userPrompt);
  if (!asksInstances && !asksClientsWithCoupon) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (!toolNames.has("coupons.list") || !toolNames.has("coupons.instances")) {
    return result;
  }

  const couponName = extractCouponNameFromPrompt(userPrompt);
  if (!couponName && !asksInstances) {
    return result;
  }

  const listStepId = "list-coupons";
  const instancesStepId = "list-instances";
  const idBinding = couponName
    ? resolveCouponIdBinding(listStepId, userPrompt) ??
      `{{steps.${listStepId}.data.items[?name=${couponName}].id}}`
    : `{{steps.${listStepId}.data.items[0].id}}`;

  const steps: PlanStep[] = [
    {
      id: listStepId,
      toolName: "coupons.list",
      description: "Listar cupons para localizar o cupom citado",
      parameters: {},
      dependsOn: [],
      requiresConfirmation: false,
    },
    {
      id: instancesStepId,
      toolName: "coupons.instances",
      description: "Listar instâncias do cupom",
      parameters: {},
      parameterBindings: { id: idBinding },
      dependsOn: [listStepId],
      requiresConfirmation: false,
    },
  ];

  if (asksClientsWithCoupon && toolNames.has("clients.list")) {
    steps.push({
      id: "list-clients",
      toolName: "clients.list",
      description: "Listar clientes para identificar quem recebeu o cupom",
      parameters: {},
      dependsOn: [instancesStepId],
      requiresConfirmation: false,
    });
  }

  return {
    status: "planned",
    intent: asksClientsWithCoupon
      ? `Clientes com cupom ${couponName ?? "citado"}`
      : `Instâncias do cupom ${couponName ?? "citado"}`,
    plan: {
      intent: asksClientsWithCoupon
        ? `Clientes com cupom ${couponName ?? "citado"}`
        : `Instâncias do cupom ${couponName ?? "citado"}`,
      steps,
      risks: [],
      confirmationsRequired: [],
    },
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}

function fixReactivationPlan(
  result: PlanResult,
  days: number,
  discount: string,
): PlanResult {
  if (!result.plan) return result;

  const steps = result.plan.steps
    .filter(
      (step) =>
        step.toolName !== "clients.inactive" &&
        step.toolName !== "coupons.assignGroup",
    )
    .map((step) => {
      if (step.toolName === "clients.createGroup") {
        return {
          ...step,
          parameters: {
            name: `Reativacao ${days} dias`,
            description: `Clientes sem visita ha ${days} dias`,
            rules: { inactiveDays: days },
          },
        };
      }
      if (step.toolName === "coupons.create") {
        return {
          ...step,
          parameters: {
            ...step.parameters,
            name: step.parameters.name ?? `Reativacao ${discount}`,
            benefitText: discount,
            type: step.parameters.type ?? "singleCode",
          },
        };
      }
      return step;
    });

  const hasCreateGroup = steps.some(
    (step) => step.toolName === "clients.createGroup",
  );
  const hasCreateCoupon = steps.some(
    (step) => step.toolName === "coupons.create",
  );

  if (!hasCreateGroup) {
    steps.unshift({
      id: "create-inactive-group",
      toolName: "clients.createGroup",
      description: `Criar grupo dinamico de clientes inativos ha ${days} dias`,
      parameters: {
        name: `Reativacao ${days} dias`,
        description: `Clientes sem visita ha ${days} dias`,
        rules: { inactiveDays: days },
      },
      dependsOn: [],
      requiresConfirmation: false,
    });
  }

  if (!hasCreateCoupon) {
    const groupStepId =
      steps.find((step) => step.toolName === "clients.createGroup")?.id ??
      "create-inactive-group";
    steps.push({
      id: "create-coupon",
      toolName: "coupons.create",
      description: `Criar cupom de reativacao (${discount})`,
      parameters: {
        name: `Reativacao ${discount}`,
        benefitText: discount,
        type: "singleCode",
      },
      dependsOn: [groupStepId],
      requiresConfirmation: false,
    });
  }

  const createGroupStepId =
    steps.find((step) => step.toolName === "clients.createGroup")?.id ??
    "create-inactive-group";
  const createCouponStepId =
    steps.find((step) => step.toolName === "coupons.create")?.id ??
    "create-coupon";

  steps.push({
    id: "assign-coupon",
    toolName: "coupons.assignGroup",
    description: "Distribuir cupom para o grupo de inativos",
    parameters: {},
    parameterBindings: {
      id: `{{steps.${createCouponStepId}.data.id}}`,
      groupId: `{{steps.${createGroupStepId}.data.id}}`,
    },
    dependsOn: [createCouponStepId],
    requiresConfirmation: false,
  });

  return {
    ...result,
    status: "planned",
    intent: `Campanha de reativacao — inativos ha ${days} dias com cupom ${discount}`,
    plan: {
      ...result.plan,
      intent: `Campanha de reativacao — inativos ha ${days} dias com cupom ${discount}`,
      steps,
    },
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}

/**
 * Campanha de reativacao: createGroup(rules.inactiveDays) → coupons.create → coupons.assignGroup.
 */
export function applyReactivationCampaignPlanFromPrompt(
  result: PlanResult,
  userPrompt: string,
  tools: ToolMetadata[],
): PlanResult {
  if (!promptAsksReactivationCampaign(userPrompt)) {
    return result;
  }

  const toolNames = new Set(tools.map((tool) => tool.name));
  if (
    !toolNames.has("clients.createGroup") ||
    !toolNames.has("coupons.create") ||
    !toolNames.has("coupons.assignGroup")
  ) {
    return result;
  }

  const days = extractInactiveDaysFromPrompt(userPrompt) ?? 60;
  const discount = extractCouponDiscountHintFromPrompt(userPrompt) ?? "15%";

  if (result.status === "planned" && result.plan) {
    return fixReactivationPlan(result, days, discount);
  }

  const plan: Plan = {
    intent: `Campanha de reativacao — inativos ha ${days} dias com cupom ${discount}`,
    steps: [
      {
        id: "create-inactive-group",
        toolName: "clients.createGroup",
        description: `Criar grupo dinamico de clientes inativos ha ${days} dias`,
        parameters: {
          name: `Reativacao ${days} dias`,
          description: `Clientes sem visita ha ${days} dias`,
          rules: { inactiveDays: days },
        },
        dependsOn: [],
        requiresConfirmation: false,
      },
      {
        id: "create-coupon",
        toolName: "coupons.create",
        description: `Criar cupom de reativacao (${discount})`,
        parameters: {
          name: `Reativacao ${discount}`,
          benefitText: discount,
          type: "singleCode",
        },
        dependsOn: ["create-inactive-group"],
        requiresConfirmation: false,
      },
      {
        id: "assign-coupon",
        toolName: "coupons.assignGroup",
        description: "Distribuir cupom para o grupo de inativos",
        parameters: {},
        parameterBindings: {
          id: "{{steps.create-coupon.data.id}}",
          groupId: "{{steps.create-inactive-group.data.id}}",
        },
        dependsOn: ["create-coupon"],
        requiresConfirmation: false,
      },
    ],
    risks: [],
    confirmationsRequired: [],
  };

  return {
    status: "planned",
    intent: plan.intent,
    plan,
    ambiguityReasons: [],
    missingInformation: [],
    clarificationQuestion: undefined,
  };
}
