import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { disconnectSocket } from "../lib/socket";
import type { Me } from "../lib/types";

export const meQueryKey = ["me"] as const;

async function fetchMe(): Promise<Me | null> {
  const { user } = await api<{ user: Me | null }>("/auth/me");
  return user;
}

export function useAuth() {
  const qc = useQueryClient();
  const me = useQuery({ queryKey: meQueryKey, queryFn: fetchMe, staleTime: 5 * 60_000 });

  const login = useMutation({
    mutationFn: (input: { email: string; password: string }) => api("/auth/login", { method: "POST", body: input }),
    onSuccess: async () => {
      qc.clear();
      await qc.fetchQuery({ queryKey: meQueryKey, queryFn: fetchMe });
    },
  });

  const register = useMutation({
    mutationFn: (input: unknown) => api("/auth/register", { method: "POST", body: input }),
    onSuccess: async () => {
      qc.clear();
      await qc.fetchQuery({ queryKey: meQueryKey, queryFn: fetchMe });
    },
  });

  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSettled: () => {
      disconnectSocket();
      qc.clear();
      qc.setQueryData(meQueryKey, null);
    },
  });

  return {
    user: me.data ?? null,
    isLoading: me.isLoading,
    login,
    register,
    logout,
  };
}
