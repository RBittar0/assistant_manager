import { z } from "zod";

export const revenueSchema = z.object({});

export const ordersSchema = z.object({});

export const reservationsSchema = z.object({});

export const conversationsSchema = z.object({});

export const couponReturnsSchema = z.object({});

export const topItemsSchema = z.object({});

export type revenueInput = z.infer<typeof revenueSchema>;
export type ordersInput = z.infer<typeof ordersSchema>;
export type reservationsInput = z.infer<typeof reservationsSchema>;
export type conversationsInput = z.infer<typeof conversationsSchema>;
export type couponReturnsInput = z.infer<typeof couponReturnsSchema>;
export type topItemsInput = z.infer<typeof topItemsSchema>;
