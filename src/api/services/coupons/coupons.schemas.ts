import { z } from "zod";

export const listSchema = z.object({
  status: z.string().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
});

export const createSchema = z.object({
  name: z.string(),
  type: z.enum(["singleCode", "uniqueCode"]).optional(),
  benefitText: z.string().optional(),
  description: z.string().optional(),
  maxRedeems: z.number().optional(),
  maxUsages: z.number().optional(),
});

export const analyticsSchema = z.object({
  id: z.string(),
});

export const instancesSchema = z.object({
  id: z.string(),
  state: z.string().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
});

export const assignGroupSchema = z.object({
  id: z.string(),
  groupId: z.string(),
});

export const assignClientSchema = z.object({
  id: z.string(),
  clientId: z.string(),
});

export const assignInstanceSchema = z.object({
  id: z.string(),
  instanceId: z.string(),
  clientId: z.string(),
});

export const deactivateSchema = z.object({
  id: z.string(),
});

export const getSchema = z.object({
  id: z.string(),
});

export const updateSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  description: z.string().optional(),
  benefitText: z.string().optional(),
});

export type listInput = z.infer<typeof listSchema>;
export type createInput = z.infer<typeof createSchema>;
export type analyticsInput = z.infer<typeof analyticsSchema>;
export type instancesInput = z.infer<typeof instancesSchema>;
export type assignGroupInput = z.infer<typeof assignGroupSchema>;
export type assignClientInput = z.infer<typeof assignClientSchema>;
export type assignInstanceInput = z.infer<typeof assignInstanceSchema>;
export type deactivateInput = z.infer<typeof deactivateSchema>;
export type getInput = z.infer<typeof getSchema>;
export type updateInput = z.infer<typeof updateSchema>;
