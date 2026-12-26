"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { loginUser, logoutUser, registerUser } from "@/lib/api/auth.api";
import {
  isBackendConfigured,
  performTokenRefresh,
  setAccessToken,
  setUnauthorizedHandler,
} from "@/lib/api-client";
import type { LoginFormValues, RegisterFormValues } from "@/lib/schemas";
import type { UserDto } from "@/lib/types";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

const ACTIVE_WORKSPACE_STORAGE_KEY = "devtrack_active_workspace_id";

interface AuthContextValue {
  user: UserDto | null;
  status: AuthStatus;
  activeWorkspaceId: string | null;
  setActiveWorkspaceId: (workspaceId: string | null) => void;
  login: (values: LoginFormValues) => Promise<void>;
  register: (values: RegisterFormValues) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AppProviders({ children }: Readonly<{ children: ReactNode }>) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const [user, setUser] = useState<UserDto | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [activeWorkspaceId, setActiveWorkspaceIdState] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(ACTIVE_WORKSPACE_STORAGE_KEY);
  });

  const setActiveWorkspaceId = useCallback((workspaceId: string | null) => {
    setActiveWorkspaceIdState(workspaceId);
    if (typeof window !== "undefined") {
      if (workspaceId) {
        window.localStorage.setItem(ACTIVE_WORKSPACE_STORAGE_KEY, workspaceId);
      } else {
        window.localStorage.removeItem(ACTIVE_WORKSPACE_STORAGE_KEY);
      }
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setStatus("unauthenticated");
      queryClient.clear();
    });

    return () => setUnauthorizedHandler(null);
  }, [queryClient]);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const session = await performTokenRefresh();
      if (!active) return;

      if (session) {
        setUser(session.user);
        setStatus("authenticated");
      } else {
        setUser(null);
        setStatus("unauthenticated");
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (values: LoginFormValues) => {
    if (!isBackendConfigured()) {
      throw new Error(
        "This preview is running in frontend-only mode (no live API connected). Try /demo for the interactive workspace.",
      );
    }
    const session = await loginUser(values);
    setUser(session.user);
    setStatus("authenticated");
  }, []);

  const register = useCallback(async (values: RegisterFormValues) => {
    if (!isBackendConfigured()) {
      throw new Error(
        "This preview is running in frontend-only mode (no live API connected). Try /demo for the interactive workspace.",
      );
    }
    const session = await registerUser(values);
    setUser(session.user);
    setStatus("authenticated");
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setAccessToken(null);
    setUser(null);
    setStatus("unauthenticated");
    setActiveWorkspaceId(null);
    queryClient.clear();
  }, [queryClient, setActiveWorkspaceId]);

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            user,
            status,
            activeWorkspaceId,
            setActiveWorkspaceId,
            login,
            register,
            logout,
          }}
        >
          {children}
        </AuthContext.Provider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AppProviders");
  }
  return ctx;
}
