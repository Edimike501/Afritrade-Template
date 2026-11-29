import {
  UpdatePlatformSettingSchema,
  type PlatformSettingDto,
  type UpdatePlatformSettingInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export type { PlatformSettingDto, UpdatePlatformSettingInput };

export async function getAdminSettings(
  client: ApiClient = defaultApiClient,
): Promise<PlatformSettingDto[]> {
  const res = await client.get<PlatformSettingDto[]>("/admin/settings");
  return res.data;
}

export async function updateAdminSetting(
  input: UpdatePlatformSettingInput,
  client: ApiClient = defaultApiClient,
): Promise<PlatformSettingDto> {
  const validated = UpdatePlatformSettingSchema.parse(input);
  const res = await client.patch<PlatformSettingDto>("/admin/settings", validated);
  return res.data;
}
