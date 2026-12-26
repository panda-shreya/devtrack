import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";
import type { ApiErrorEnvelope, ApiSuccessEnvelope, AuthSessionDto } from "./types";

const EXPLICIT_API_URL = process.env.NEXT_PUBLIC_API_URL?.trim();
const API_BASE_URL = EXPLICIT_API_URL || "http://localhost:4000/api/v1";

export function isBackendConfigured(): boolean {
  if (EXPLICIT_API_URL) {
    return true;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1";
  }
  return false;
}

export function resolveBackendUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) {
    return pathOrUrl;
  }
  const normalizedBase = API_BASE_URL.replace(/\/api\/v1\/?$/, "");
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${normalizedBase}${normalizedPath}`;
}

let inMemoryAccessToken: string | null = null;
let inFlightRefresh: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

interface RetriableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

/**
 * Attempts a single coalesced session refresh using the HttpOnly refresh cookie.
 */
export async function performTokenRefresh(): Promise<AuthSessionDto | null> {
  if (!isBackendConfigured()) {
    setAccessToken(null);
    return null;
  }
  try {
    const response = await axios.post<ApiSuccessEnvelope<AuthSessionDto>>(
      `${API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true, timeout: 15000 },
    );
    const session = response.data.data;
    setAccessToken(session.accessToken);
    return session;
  } catch {
    setAccessToken(null);
    return null;
  }
}

async function getRefreshedAccessToken(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = performTokenRefresh()
      .then((session) => session?.accessToken ?? null)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
}

apiClient.interceptors.request.use((config) => {
  if (config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  const token = getAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorEnvelope>) => {
    const originalRequest = error.config as RetriableRequestConfig | undefined;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url ?? "";

    const isAuthAttempt =
      requestUrl.includes("/auth/login") ||
      requestUrl.includes("/auth/register") ||
      requestUrl.includes("/auth/refresh");

    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthAttempt) {
      originalRequest._retry = true;
      const newToken = await getRefreshedAccessToken();
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(originalRequest);
      }
      unauthorizedHandler?.();
    }

    return Promise.reject(error);
  },
);

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (axios.isAxiosError<ApiErrorEnvelope>(error)) {
    if (!error.response) {
      if (!isBackendConfigured()) {
        return "This preview is running in frontend-only mode (no live API server connected). Explore the interactive sandbox at /demo, or configure NEXT_PUBLIC_API_URL.";
      }
      return "Unable to reach the DevTrack API server. Verify the backend is running and reachable.";
    }
    const envelope = error.response.data?.error;
    if (envelope) {
      const firstDetail = envelope.details?.[0];
      if (firstDetail?.message) {
        return firstDetail.field
          ? `${firstDetail.field}: ${firstDetail.message}`
          : firstDetail.message;
      }
      if (envelope.message) {
        return envelope.message;
      }
    }
  }

  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }

  return fallback;
}
