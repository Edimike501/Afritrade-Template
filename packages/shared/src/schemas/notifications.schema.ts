import { z } from "zod";
import { NotificationTypeSchema } from "../constants/reference-maps";
import { PaginatedQuerySchema } from "../validation/pagination";

export const NotificationDtoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  type: NotificationTypeSchema,
  title: z.string(),
  body: z.string().nullable().optional(),
  payload: z.record(z.string(), z.unknown()).nullable().optional(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

export const NotificationQuerySchema = PaginatedQuerySchema.extend({
  unreadOnly: z
    .preprocess((val) => {
      if (val === "false" || val === "0") return false;
      if (val === "true" || val === "1") return true;
      return val;
    }, z.coerce.boolean())
    .optional(),
});
export type NotificationQuery = z.infer<typeof NotificationQuerySchema>;
