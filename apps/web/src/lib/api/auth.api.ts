import { apiClient, setAccessToken } from "../api-client";
import type { LoginFormValues, RegisterFormValues } from "../schemas";
import type { ApiSuccessEnvelope, AuthSessionDto, UserDto } from "../types";

export async function registerUser(payload: RegisterFormValues): Promise<AuthSessionDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<AuthSessionDto>>("/auth/register", payload);
  setAccessToken(res.data.data.accessToken);
  return res.data.data;
}

export async function loginUser(payload: LoginFormValues): Promise<AuthSessionDto> {
  const res = await apiClient.post<ApiSuccessEnvelope<AuthSessionDto>>("/auth/login", payload);
  setAccessToken(res.data.data.accessToken);
  return res.data.data;
}

export async function logoutUser(): Promise<void> {
  try {
    await apiClient.post("/auth/logout");
  } finally {
    setAccessToken(null);
  }
}

export async function fetchCurrentUser(): Promise<UserDto> {
  const res = await apiClient.get<ApiSuccessEnvelope<{ user: UserDto }>>("/auth/me");
  return res.data.data.user;
}
