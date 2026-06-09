import { z } from "zod";

export const listSchema = z.object({});

export const createSchema = z.object({});

export const analyticsSchema = z.object({});

export const getSchema = z.object({});

export const updateSchema = z.object({});

export const deleteSchema = z.object({});

export type listInput = z.infer<typeof listSchema>;
export type createInput = z.infer<typeof createSchema>;
export type analyticsInput = z.infer<typeof analyticsSchema>;
export type getInput = z.infer<typeof getSchema>;
export type updateInput = z.infer<typeof updateSchema>;
export type deleteInput = z.infer<typeof deleteSchema>;
