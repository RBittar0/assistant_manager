import { z } from "zod";

export const listSchema = z.object({
  date: z.string().optional(),
  status: z.string().optional(),
  clientId: z.string().optional(),
});

export const createSchema = z.object({
  clientId: z.string(),
  start: z.number(),
  adults: z.number(),
  children: z.number().optional(),
  areaId: z.enum(["area_salao", "area_varanda", "area_mezanino"]).optional(),
  description: z.string().optional(),
});

export const availabilitySchema = z.object({
  date: z.string().optional(),
});

export const getSchema = z.object({
  id: z.string(),
});

export const updateSchema = z.object({
  id: z.string(),
  areaId: z.enum(["area_salao", "area_varanda", "area_mezanino"]).optional(),
  adults: z.number().optional(),
  children: z.number().optional(),
  tableId: z.string().optional(),
  description: z.string().optional(),
});

export const confirmSchema = z.object({
  id: z.string(),
});

export const cancelSchema = z.object({
  id: z.string(),
  reasonCode: z.string().optional(),
  reasonText: z.string().optional(),
});

export const rescheduleSchema = z.object({
  id: z.string(),
  start: z.number(),
});

export type listInput = z.infer<typeof listSchema>;
export type createInput = z.infer<typeof createSchema>;
export type availabilityInput = z.infer<typeof availabilitySchema>;
export type getInput = z.infer<typeof getSchema>;
export type updateInput = z.infer<typeof updateSchema>;
export type confirmInput = z.infer<typeof confirmSchema>;
export type cancelInput = z.infer<typeof cancelSchema>;
export type rescheduleInput = z.infer<typeof rescheduleSchema>;
