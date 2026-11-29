import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getAdminSettings,
  updateAdminSetting,
  type UpdatePlatformSettingInput,
} from "../api/settings.api";

export const settingsKeys = {
  all: ["settings"] as const,
  admin: () => [...settingsKeys.all, "admin"] as const,
};

export function useAdminSettings() {
  return useQuery({
    queryKey: settingsKeys.admin(),
    queryFn: () => getAdminSettings(),
  });
}

export function useUpdateAdminSetting() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdatePlatformSettingInput) => updateAdminSetting(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settingsKeys.all });
    },
  });
}
