import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteMediaAsset,
  getMediaAsset,
  moderateMedia,
  uploadMedia,
  type ModerateMediaInput,
  type UploadMediaInput,
} from "../api/media.api";
import { bidKeys } from "./bids.hooks";
import { catalogKeys } from "./catalog.hooks";
import { requirementKeys } from "./requirements.hooks";

export const mediaKeys = {
  all: ["media"] as const,
  detail: (id: string) => [...mediaKeys.all, "detail", id] as const,
};

export function useMediaAsset(id: string) {
  return useQuery({
    queryKey: mediaKeys.detail(id),
    queryFn: () => getMediaAsset(id),
    enabled: Boolean(id),
  });
}

export function useUploadMedia() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UploadMediaInput) => uploadMedia(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: mediaKeys.all });
    },
  });
}

export function useDeleteMediaAsset() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteMediaAsset(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: mediaKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: mediaKeys.all });
    },
  });
}

export function useModerateMedia() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ModerateMediaInput }) =>
      moderateMedia(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: mediaKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: mediaKeys.all });
      queryClient.invalidateQueries({ queryKey: catalogKeys.all });
      queryClient.invalidateQueries({ queryKey: requirementKeys.all });
      queryClient.invalidateQueries({ queryKey: bidKeys.all });
    },
  });
}
