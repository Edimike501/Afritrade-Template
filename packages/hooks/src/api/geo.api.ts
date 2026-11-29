import {
  CreateCategorySchema,
  CreateMeasureUnitSchema,
  CreateVehicleTypeSchema,
  UpdateCategorySchema,
  UpdateMeasureUnitSchema,
  UpdateVehicleTypeSchema,
  type CategoryDto,
  type CountryDto,
  type CreateCategoryInput,
  type CreateMeasureUnitInput,
  type CreateVehicleTypeInput,
  type CurrencyDto,
  type MeasureUnitDto,
  type UpdateCategoryInput,
  type UpdateMeasureUnitInput,
  type UpdateVehicleTypeInput,
  type VehicleTypeDto,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export type {
  CategoryDto,
  CountryDto,
  CreateCategoryInput,
  CreateMeasureUnitInput,
  CreateVehicleTypeInput,
  CurrencyDto,
  MeasureUnitDto,
  UpdateCategoryInput,
  UpdateMeasureUnitInput,
  UpdateVehicleTypeInput,
  VehicleTypeDto,
};

export async function getCountries(client: ApiClient = defaultApiClient): Promise<CountryDto[]> {
  const res = await client.get<CountryDto[]>("/countries");
  return res.data;
}

export async function getCurrencies(client: ApiClient = defaultApiClient): Promise<CurrencyDto[]> {
  const res = await client.get<CurrencyDto[]>("/currencies");
  return res.data;
}

export async function getExchangeRates(
  client: ApiClient = defaultApiClient,
): Promise<Record<string, number>> {
  const res = await client.get<Record<string, number>>("/currencies/rates");
  return res.data;
}

export async function getCategories(client: ApiClient = defaultApiClient): Promise<CategoryDto[]> {
  const res = await client.get<CategoryDto[]>("/categories");
  return res.data;
}

export async function getAdminCategories(
  client: ApiClient = defaultApiClient,
): Promise<CategoryDto[]> {
  const res = await client.get<CategoryDto[]>("/admin/categories");
  return res.data;
}

export async function createCategory(
  input: CreateCategoryInput,
  client: ApiClient = defaultApiClient,
): Promise<CategoryDto> {
  const validated = CreateCategorySchema.parse(input);
  const res = await client.post<CategoryDto>("/admin/categories", validated);
  return res.data;
}

export async function updateCategory(
  id: string,
  input: UpdateCategoryInput,
  client: ApiClient = defaultApiClient,
): Promise<CategoryDto> {
  const validated = UpdateCategorySchema.parse(input);
  const res = await client.patch<CategoryDto>(`/admin/categories/${id}`, validated);
  return res.data;
}

export async function getMeasureUnits(
  client: ApiClient = defaultApiClient,
): Promise<MeasureUnitDto[]> {
  const res = await client.get<MeasureUnitDto[]>("/measure-units");
  return res.data;
}

export async function getAdminMeasureUnits(
  client: ApiClient = defaultApiClient,
): Promise<MeasureUnitDto[]> {
  const res = await client.get<MeasureUnitDto[]>("/admin/measure-units");
  return res.data;
}

export async function createMeasureUnit(
  input: CreateMeasureUnitInput,
  client: ApiClient = defaultApiClient,
): Promise<MeasureUnitDto> {
  const validated = CreateMeasureUnitSchema.parse(input);
  const res = await client.post<MeasureUnitDto>("/admin/measure-units", validated);
  return res.data;
}

export async function updateMeasureUnit(
  id: string,
  input: UpdateMeasureUnitInput,
  client: ApiClient = defaultApiClient,
): Promise<MeasureUnitDto> {
  const validated = UpdateMeasureUnitSchema.parse(input);
  const res = await client.patch<MeasureUnitDto>(`/admin/measure-units/${id}`, validated);
  return res.data;
}

export async function getVehicleTypes(
  client: ApiClient = defaultApiClient,
): Promise<VehicleTypeDto[]> {
  const res = await client.get<VehicleTypeDto[]>("/vehicle-types");
  return res.data;
}

export async function getAdminVehicleTypes(
  client: ApiClient = defaultApiClient,
): Promise<VehicleTypeDto[]> {
  const res = await client.get<VehicleTypeDto[]>("/admin/vehicle-types");
  return res.data;
}

export async function createVehicleType(
  input: CreateVehicleTypeInput,
  client: ApiClient = defaultApiClient,
): Promise<VehicleTypeDto> {
  const validated = CreateVehicleTypeSchema.parse(input);
  const res = await client.post<VehicleTypeDto>("/admin/vehicle-types", validated);
  return res.data;
}

export async function updateVehicleType(
  id: string,
  input: UpdateVehicleTypeInput,
  client: ApiClient = defaultApiClient,
): Promise<VehicleTypeDto> {
  const validated = UpdateVehicleTypeSchema.parse(input);
  const res = await client.patch<VehicleTypeDto>(`/admin/vehicle-types/${id}`, validated);
  return res.data;
}
