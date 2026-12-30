// Holds the server-issued custom Admin Bearer token in JS memory only (never localStorage).
let memoryAdminToken: string | null = null;
let memoryAdminUsername: string | null = null;

export function setAdminSession(token: string, username: string): void {
  memoryAdminToken = token;
  memoryAdminUsername = username;
}

export function clearAdminSession(): void {
  memoryAdminToken = null;
  memoryAdminUsername = null;
}

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export function getAdminUsername(): string | null {
  return memoryAdminUsername;
}

export async function logoutCustomAdmin(): Promise<void> {
  const token = memoryAdminToken;
  clearAdminSession();
  if (!token) return;
  try {
    await fetch('/api/admin/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    // Best-effort server revocation
  }
}
