import { z } from "zod";

export const getSchema = z.object({});

export const updateSchema = z.object({});

export const getHoursSchema = z.object({});

export const updateHoursSchema = z.object({});

export const membersSchema = z.object({});

export const featuresSchema = z.object({});

export type getInput = z.infer<typeof getSchema>;
export type updateInput = z.infer<typeof updateSchema>;
export type getHoursInput = z.infer<typeof getHoursSchema>;
export type updateHoursInput = z.infer<typeof updateHoursSchema>;
export type membersInput = z.infer<typeof membersSchema>;
export type featuresInput = z.infer<typeof featuresSchema>;
