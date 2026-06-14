import { z } from "zod";

export const merchantsSchema = z.object({});

export const listSchema = z.object({
  date: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
});

export const getSchema = z.object({
  id: z.string(),
});

export const confirmSchema = z.object({
  id: z.string(),
});

export const dispatchSchema = z.object({
  id: z.string(),
});

export const cancelSchema = z.object({
  id: z.string(),
});

export type merchantsInput = z.infer<typeof merchantsSchema>;
export type listInput = z.infer<typeof listSchema>;
export type getInput = z.infer<typeof getSchema>;
export type confirmInput = z.infer<typeof confirmSchema>;
export type dispatchInput = z.infer<typeof dispatchSchema>;
export type cancelInput = z.infer<typeof cancelSchema>;
