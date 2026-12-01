import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, errorMessage } from "./client";
import type { HistoryFilters, HistoryPage, RequestLog } from "./types";

export const historyKeys = {
  all: ["history"] as const,
  list: (f: HistoryFilters) => ["history", "list", f] as const,
  detail: (id: string) => ["history", "detail", id] as const,
};

export function useHistory(filters: HistoryFilters, autoRefresh: boolean) {
  return useQuery({
    queryKey: historyKeys.list(filters),
    queryFn: async () => (await api.get<HistoryPage>("/history", { params: filters })).data,
    placeholderData: (prev) => prev,
    refetchInterval: autoRefresh ? 3000 : false,
  });
}

export function useHistoryEntry(id: string | undefined) {
  return useQuery({
    queryKey: historyKeys.detail(id ?? ""),
    queryFn: async () => (await api.get<RequestLog>(`/history/${id}`)).data,
    enabled: !!id,
  });
}

export function useReplay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.post<RequestLog>(`/history/${id}/replay`)).data,
    onSuccess: (log) => {
      qc.setQueryData(historyKeys.detail(log.id), log);
      qc.invalidateQueries({ queryKey: ["history", "list"] });
      toast.success(`Replayed: ${log.response.status_code} in ${Math.round(log.execution_time_ms)} ms`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function useDeleteHistoryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/history/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: historyKeys.all });
      toast.success("History entry deleted");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export function useClearHistory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.delete<{ deleted: number }>("/history")).data,
    onSuccess: ({ deleted }) => {
      qc.invalidateQueries({ queryKey: historyKeys.all });
      toast.success(`Cleared ${deleted} history ${deleted === 1 ? "entry" : "entries"}`);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}
