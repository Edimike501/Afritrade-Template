import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createProduct,
  getAdminProducts,
  getProductById,
  getProducts,
  getSupplierProducts,
  updateProduct,
  type AdminProductQueryParams,
  type CreateProductInput,
  type ProductQueryParams,
  type UpdateProductInput,
} from "../api/catalog.api";
import { dashboardKeys } from "./dashboard.hooks";

export interface CatalogQueryOptions {
  refetchInterval?: number | false;
}

export const catalogKeys = {
  all: ["catalog"] as const,
  list: (params?: ProductQueryParams) => [...catalogKeys.all, "list", params ?? {}] as const,
  adminList: (params?: AdminProductQueryParams) =>
    [...catalogKeys.all, "admin-list", params ?? {}] as const,
  detail: (id: string) => [...catalogKeys.all, "detail", id] as const,
  supplier: () => [...catalogKeys.all, "supplier"] as const,
};

export function useProducts(params?: ProductQueryParams, options?: CatalogQueryOptions) {
  return useQuery({
    queryKey: catalogKeys.list(params),
    queryFn: () => getProducts(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function useAdminProducts(
  params?: AdminProductQueryParams,
  options?: CatalogQueryOptions,
) {
  return useQuery({
    queryKey: catalogKeys.adminList(params),
    queryFn: () => getAdminProducts(params),
    refetchInterval: options?.refetchInterval,
  });
}

export function useProduct(id: string, options?: CatalogQueryOptions) {
  return useQuery({
    queryKey: catalogKeys.detail(id),
    queryFn: () => getProductById(id),
    enabled: Boolean(id),
    refetchInterval: options?.refetchInterval,
  });
}

export function useSupplierProducts(options?: CatalogQueryOptions) {
  return useQuery({
    queryKey: catalogKeys.supplier(),
    queryFn: () => getSupplierProducts(),
    refetchInterval: options?.refetchInterval,
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProductInput) => createProduct(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: catalogKeys.all });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}

export function useUpdateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateProductInput }) =>
      updateProduct(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: catalogKeys.all });
      queryClient.invalidateQueries({ queryKey: catalogKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: catalogKeys.supplier() });
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });
}
