import { z } from "zod";

export const listSchema = z.object({});

export const createSchema = z.object({});

export const statsSchema = z.object({});

export const getSchema = z.object({});

export const updateStatusSchema = z.object({});

export const cancelSchema = z.object({});

export type listInput = z.infer<typeof listSchema>;
export type createInput = z.infer<typeof createSchema>;
export type statsInput = z.infer<typeof statsSchema>;
export type getInput = z.infer<typeof getSchema>;
export type updateStatusInput = z.infer<typeof updateStatusSchema>;
export type cancelInput = z.infer<typeof cancelSchema>;
