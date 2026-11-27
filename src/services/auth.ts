
const API_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

export interface User {
  id: number;
  email: string;
  first_name: string;
  last_name: string;
}

interface AuthTokens {
  access: string;
  refresh: string;
}

interface ApiError {
  detail?: string;
  message?: string;
  email?: string[];
  password?: string[];
  non_field_errors?: string[];
}

async function postRequest<T>(
  endpoint: string,
  data: Record<string, string>,
): Promise<T> {
  const response = await fetch(`${API_URL}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = result as ApiError;

    const message =
      error.detail ||
      error.message ||
      error.email?.[0] ||
      error.password?.[0] ||
      error.non_field_errors?.[0] ||
      "Something went wrong. Please try again.";

    throw new Error(message);
  }

  return result as T;
}

export async function login(
  email: string,
  password: string,
): Promise<void> {
  const tokens = await postRequest<AuthTokens>(
    "/api/auth/login/",
    { email, password },
  );

  // Keep authentication tokens for this browser session.
  sessionStorage.setItem("access_token", tokens.access);
  sessionStorage.setItem("refresh_token", tokens.refresh);
}

export async function signup(
  first_name: string,
  last_name: string,
  email: string,
  password: string,
  
): Promise<void> {
  await postRequest<User>(
    "/api/auth/register/",
    {
      first_name,
      last_name,
      email,
      password,
      
    },
  );
}
export function logout(): void {
  sessionStorage.removeItem("access_token");
  sessionStorage.removeItem("refresh_token");
}


export async function verifyToken(): Promise<boolean> {
  const accessToken = sessionStorage.getItem("access_token");

  if (!accessToken) {
    return false;
  }

  try {
    const response = await fetch(`${API_URL}/api/auth/verify/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ token: accessToken }),
    });

    return response.ok;
  } catch {
    return false;
  }
}

export async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = sessionStorage.getItem("refresh_token");

  if (!refreshToken) {
    logout();
    return false;
  }

  try {
    const response = await fetch(`${API_URL}/api/auth/refresh/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ refresh: refreshToken }),
    });

    if (!response.ok) {
      logout();
      return false;
    }

    const result = await response.json();

    sessionStorage.setItem("access_token", result.access);

    return true;
  } catch {
    logout();
    return false;
  }
}
