import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { MeResponse } from "@shared/types";

interface SessionValue {
  loading: boolean;
  me: MeResponse | null;
  refresh: () => Promise<MeResponse | null>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<MeResponse | null>(null);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/auth/me", { credentials: "include" });
    if (!response.ok) {
      setMe(null);
      return null;
    }
    const data = (await response.json()) as MeResponse | { user: null };
    if (!data || !("account" in data) || !data.user) {
      setMe(null);
      return null;
    }
    setMe(data);
    return data;
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    setMe(null);
  }, []);

  return <SessionContext.Provider value={{ loading, me, refresh, logout }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error("Sessão indisponível");
  return value;
}
