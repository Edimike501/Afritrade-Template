import {
  ModerateMediaSchema,
  UploadMediaSchema,
  type MediaAssetDto,
  type ModerateMediaInput,
  type UploadMediaInput,
} from "@afritrade/shared";
import { defaultApiClient, type ApiClient } from "../client";

export type { MediaAssetDto, ModerateMediaInput, UploadMediaInput };

export async function uploadMedia(
  input: UploadMediaInput,
  client: ApiClient = defaultApiClient,
): Promise<MediaAssetDto> {
  const validated = UploadMediaSchema.parse(input);
  const res = await client.post<MediaAssetDto>("/media/upload", validated);
  return res.data;
}

export async function getMediaAsset(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<MediaAssetDto> {
  const res = await client.get<MediaAssetDto>(`/media/${id}`);
  return res.data;
}

export async function deleteMediaAsset(
  id: string,
  client: ApiClient = defaultApiClient,
): Promise<{ deleted: boolean; id: string }> {
  const res = await client.delete<{ deleted: boolean; id: string }>(`/media/${id}`);
  return res.data;
}

export async function moderateMedia(
  id: string,
  input: ModerateMediaInput,
  client: ApiClient = defaultApiClient,
): Promise<MediaAssetDto> {
  const validated = ModerateMediaSchema.parse(input);
  const res = await client.patch<MediaAssetDto>(`/admin/media/${id}/moderation`, validated);
  return res.data;
}
