import { z } from "zod";
import { PaginatedQuerySchema } from "../validation/pagination";

/**
 * @deprecated — legacy seed catalog helper. Use `Category` rows via `categoryId` UUID instead.
 */
export const PRODUCT_CATEGORIES = [
  "Agriculture",
  "Textiles",
  "Manufacturing",
  "Electronics",
  "Food & Beverage",
  "Building Materials",
] as const;

export const ProductCategoryRefSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  name: z.string(),
});
export type ProductCategoryRef = z.infer<typeof ProductCategoryRefSchema>;

const price = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, "Price must be a positive decimal with up to 2 decimals");

export const CreateProductSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(2).max(2000),
  categoryId: z.string().uuid(),
  price,
  currencyCode: z.string().length(3).toUpperCase(),
  imageUrl: z.string().url().optional(),
  mediaAssetIds: z.array(z.string().uuid()).max(5).optional(),
});
export type CreateProductInput = z.infer<typeof CreateProductSchema>;

export const UpdateProductSchema = CreateProductSchema.partial().extend({
  imageUrl: z.string().url().nullable().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateProductInput = z.infer<typeof UpdateProductSchema>;

export const ProductQuerySchema = PaginatedQuerySchema.extend({
  country: z.string().length(2).toUpperCase().optional(),
  categoryId: z.string().uuid().optional(),
  q: z.string().trim().max(80).optional(),
});
export type ProductQuery = z.infer<typeof ProductQuerySchema>;

export const AdminProductQuerySchema = ProductQuerySchema.extend({
  isActive: z
    .preprocess((val) => {
      if (val === "true") return true;
      if (val === "false") return false;
      return val;
    }, z.boolean().optional())
    .optional(),
});
export type AdminProductQuery = z.infer<typeof AdminProductQuerySchema>;
