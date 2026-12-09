import { z } from "@medusajs/framework/zod"

export const TemplateSchema = z.object({
  name: z.string().min(1).max(120),
  trigger_type: z.enum(["manual", "new_product", "price_drop", "back_in_stock"]),
  content: z.string().min(1).max(5000),
  account_ids: z.array(z.string()).default([]),
  is_active: z.boolean().default(true),
  post_mode: z.enum(["publish", "schedule", "draft"]).default("draft"),
  delay_minutes: z
    .number()
    .int()
    .min(0)
    .max(60 * 24 * 30)
    .nullable()
    .optional(),
  publish_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "use HH:mm")
    .nullable()
    .optional(),
})
