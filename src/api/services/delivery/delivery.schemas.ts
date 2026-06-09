import { z } from "zod";

export const getConfigSchema = z.object({});

export const updateConfigSchema = z.object({});

export const neighborhoodsSchema = z.object({});

export const currentPauseSchema = z.object({});

export const createPauseSchema = z.object({});

export const endPauseSchema = z.object({});

export type getConfigInput = z.infer<typeof getConfigSchema>;
export type updateConfigInput = z.infer<typeof updateConfigSchema>;
export type neighborhoodsInput = z.infer<typeof neighborhoodsSchema>;
export type currentPauseInput = z.infer<typeof currentPauseSchema>;
export type createPauseInput = z.infer<typeof createPauseSchema>;
export type endPauseInput = z.infer<typeof endPauseSchema>;
