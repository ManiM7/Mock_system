import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, errorMessage } from "./client";
import type { Mock, MockInput } from "./types";

export const mockKeys = {
  all: ["mocks"] as const,
  list: (params: object) => ["mocks", "list", params] as const,
  detail: (id: string) => ["mocks", "detail", id] as const,
};

export interface MockListParams {
  search?: string;
  method?: string;
  enabled?: boolean;
}

export function useMocks(params: MockListParams) {
  return useQuery({
    queryKey: mockKeys.list(params),
    queryFn: async () => (await api.get<Mock[]>("/mocks", { params })).data,
    placeholderData: (prev) => prev,
  });
}

export function useMock(id: string | undefined) {
  return useQuery({
    queryKey: mockKeys.detail(id ?? ""),
    queryFn: async () => (await api.get<Mock>(`/mocks/${id}`)).data,
    enabled: !!id,
  });
}

function useMockMutation<TVars>(fn: (vars: TVars) => Promise<Mock | void>, success?: (vars: TVars) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: mockKeys.all });
      const msg = success?.(vars);
      if (msg) toast.success(msg);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function useSaveMock() {
  return useMockMutation(
    async ({ id, data }: { id?: string; data: MockInput }) =>
      id ? (await api.put<Mock>(`/mocks/${id}`, data)).data : (await api.post<Mock>("/mocks", data)).data,
    ({ id }) => (id ? "Mock updated" : "Mock created"),
  );
}

export function useDeleteMock() {
  return useMockMutation(
    async (id: string) => {
      await api.delete(`/mocks/${id}`);
    },
    () => "Mock deleted",
  );
}

export function useToggleMock() {
  return useMockMutation(
    async ({ id, enabled }: { id: string; enabled: boolean }) =>
      (await api.patch<Mock>(`/mocks/${id}/toggle`, { enabled })).data,
    ({ enabled }) => (enabled ? "Mock enabled" : "Mock disabled"),
  );
}

export function useSetActiveScenario() {
  return useMockMutation(
    async ({ id, scenarioId }: { id: string; scenarioId: string }) =>
      (await api.patch<Mock>(`/mocks/${id}/active-scenario`, { scenario_id: scenarioId })).data,
    () => "Active scenario changed",
  );
}

export function useDuplicateMock() {
  return useMockMutation(
    async (id: string) => (await api.post<Mock>(`/mocks/${id}/duplicate`)).data,
    () => "Mock duplicated (disabled until you enable it)",
  );
}
