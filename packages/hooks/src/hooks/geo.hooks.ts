import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createCategory,
  createMeasureUnit,
  createVehicleType,
  getAdminCategories,
  getAdminMeasureUnits,
  getAdminVehicleTypes,
  getCategories,
  getCountries,
  getCurrencies,
  getExchangeRates,
  getMeasureUnits,
  getVehicleTypes,
  updateCategory,
  updateMeasureUnit,
  updateVehicleType,
  type CreateCategoryInput,
  type CreateMeasureUnitInput,
  type CreateVehicleTypeInput,
  type UpdateCategoryInput,
  type UpdateMeasureUnitInput,
  type UpdateVehicleTypeInput,
} from "../api/geo.api";

export const geoKeys = {
  all: ["geo"] as const,
  countries: () => [...geoKeys.all, "countries"] as const,
  currencies: () => [...geoKeys.all, "currencies"] as const,
  rates: () => [...geoKeys.all, "rates"] as const,
  categories: () => [...geoKeys.all, "categories"] as const,
  adminCategories: () => [...geoKeys.all, "admin-categories"] as const,
  measureUnits: () => [...geoKeys.all, "measure-units"] as const,
  adminMeasureUnits: () => [...geoKeys.all, "admin-measure-units"] as const,
  vehicleTypes: () => [...geoKeys.all, "vehicle-types"] as const,
  adminVehicleTypes: () => [...geoKeys.all, "admin-vehicle-types"] as const,
};

export function useCountries() {
  return useQuery({
    queryKey: geoKeys.countries(),
    queryFn: () => getCountries(),
  });
}

export function useCurrencies() {
  return useQuery({
    queryKey: geoKeys.currencies(),
    queryFn: () => getCurrencies(),
  });
}

export function useExchangeRates() {
  return useQuery({
    queryKey: geoKeys.rates(),
    queryFn: () => getExchangeRates(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: geoKeys.categories(),
    queryFn: () => getCategories(),
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: geoKeys.adminCategories(),
    queryFn: () => getAdminCategories(),
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCategoryInput) => createCategory(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.categories() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminCategories() });
    },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      updateCategory(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.categories() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminCategories() });
    },
  });
}

export function useMeasureUnits() {
  return useQuery({
    queryKey: geoKeys.measureUnits(),
    queryFn: () => getMeasureUnits(),
  });
}

export function useAdminMeasureUnits() {
  return useQuery({
    queryKey: geoKeys.adminMeasureUnits(),
    queryFn: () => getAdminMeasureUnits(),
  });
}

export function useCreateMeasureUnit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMeasureUnitInput) => createMeasureUnit(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.measureUnits() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminMeasureUnits() });
    },
  });
}

export function useUpdateMeasureUnit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateMeasureUnitInput }) =>
      updateMeasureUnit(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.measureUnits() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminMeasureUnits() });
    },
  });
}

export function useVehicleTypes() {
  return useQuery({
    queryKey: geoKeys.vehicleTypes(),
    queryFn: () => getVehicleTypes(),
  });
}

export function useAdminVehicleTypes() {
  return useQuery({
    queryKey: geoKeys.adminVehicleTypes(),
    queryFn: () => getAdminVehicleTypes(),
  });
}

export function useCreateVehicleType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateVehicleTypeInput) => createVehicleType(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.vehicleTypes() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminVehicleTypes() });
    },
  });
}

export function useUpdateVehicleType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateVehicleTypeInput }) =>
      updateVehicleType(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: geoKeys.vehicleTypes() });
      queryClient.invalidateQueries({ queryKey: geoKeys.adminVehicleTypes() });
    },
  });
}
