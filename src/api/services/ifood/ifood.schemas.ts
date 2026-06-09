import { z } from "zod";

export const merchantsSchema = z.object({});

export const listSchema = z.object({});

export const getSchema = z.object({});

export const confirmSchema = z.object({});

export const dispatchSchema = z.object({});

export const cancelSchema = z.object({});

export type merchantsInput = z.infer<typeof merchantsSchema>;
export type listInput = z.infer<typeof listSchema>;
export type getInput = z.infer<typeof getSchema>;
export type confirmInput = z.infer<typeof confirmSchema>;
export type dispatchInput = z.infer<typeof dispatchSchema>;
export type cancelInput = z.infer<typeof cancelSchema>;
