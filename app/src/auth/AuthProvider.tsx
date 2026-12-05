import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";

import { authApi } from "../api/endpoints";
import { isApiError } from "../api/errors";
import { refreshAccessToken } from "../api/refresh";
import { onSessionExpired, tokenStore } from "../api/tokens";
import type { AuthResponse, User } from "../api/types";
import type { Lang } from "../config";
import { applyLanguage, isLang } from "../i18n";
import { queryClient } from "../query/client";
import { useSettings } from "../state/settings";

export interface RegisterInput {
  email: string;
  password: string;
  full_name?: string;
  preferred_language?: Lang;
}

export interface AuthContextValue {
  user: User | null;
  /** True until the boot-time session probe finishes its first attempt. */
  loading: boolean;
  /** True while a stored session exists but the server has not confirmed it yet (sleeping Render, no network). */
  restoring: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  /** Re-read `/auth/me/` (after a profile PATCH). */
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/** Boot probe retry schedule while the server is unreachable (Render cold start, flaky data). */
const PROBE_RETRY_MS = [5_000, 10_000, 20_000, 30_000] as const;

async function acceptSession(data: AuthResponse, { fromRegister = false } = {}): Promise<User> {
  tokenStore.setAccess(data.access);
  if (data.refresh) await tokenStore.setRefresh(data.refresh);
  // The device choice wins over the profile: only a brand-new account or a device without a
  // saved language takes the server's `preferred_language`.
  const saved = useSettings.getState().language;
  if ((fromRegister || saved === null) && isLang(data.user.preferred_language)) {
    await applyLanguage(data.user.preferred_language);
  }
  return data.user;
}

/** Network, timeout or 5xx: the session may still be valid, so it is worth another try. */
const isTransient = (error: unknown): boolean => isApiError(error) && (error.isNetwork || error.status >= 500);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);
  const probing = useRef(false);

  const wipeSession = useCallback(async () => {
    await tokenStore.clear();
    queryClient.removeQueries({ queryKey: ["conversations"] });
    queryClient.removeQueries({ queryKey: ["conversation"] });
    queryClient.removeQueries({ queryKey: ["billing"] });
    setUser(null);
    setRestoring(false);
  }, []);

  /**
   * Silently mint an access token from the stored refresh token and load the profile.
   * Resolves `true` when the session is settled (signed in, or no/rejected token) and
   * `false` when the server could not be reached and a retry makes sense.
   */
  const probe = useCallback(async (): Promise<boolean> => {
    if (probing.current) return true;
    probing.current = true;
    try {
      if (!(await tokenStore.getRefresh())) return true;
      setRestoring(true);
      await refreshAccessToken({ silent: true });
      setUser(await authApi.me());
      setRestoring(false);
      return true;
    } catch (error) {
      if (isTransient(error)) return false;
      setRestoring(false); // rejected: tokens already wiped by refreshAccessToken
      return true;
    } finally {
      probing.current = false;
    }
  }, []);

  // Boot: probe once, then back off while the server is unreachable; also re-probe when the
  // app returns to the foreground with an unconfirmed session.
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const attempt = async (round: number) => {
      const settled = await probe();
      if (!active) return;
      if (round === 0) setLoading(false);
      timer = null;
      if (!settled && round < PROBE_RETRY_MS.length) {
        timer = setTimeout(() => void attempt(round + 1), PROBE_RETRY_MS[round]);
      }
    };
    void attempt(0);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && active && !timer) void attempt(PROBE_RETRY_MS.length);
    });
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, [probe]);

  // A rejected refresh anywhere (REST or SSE) signs the user out.
  useEffect(() => onSessionExpired(() => void wipeSession()), [wipeSession]);

  const login = useCallback(async (email: string, password: string) => {
    const next = await acceptSession(await authApi.login({ email, password }));
    setUser(next);
    setRestoring(false);
    return next;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const next = await acceptSession(await authApi.register(input), { fromRegister: true });
    setUser(next);
    setRestoring(false);
    return next;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout(); // posts the refresh token first, then we wipe
    } catch {
      /* best effort: local wipe below always happens */
    }
    await wipeSession();
  }, [wipeSession]);

  const refreshUser = useCallback(async () => {
    setUser(await authApi.me());
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, restoring, login, register, logout, refreshUser }),
    [user, loading, restoring, login, register, logout, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
