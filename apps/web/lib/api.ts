export type User = { id: string; email: string };
export type AuthStatus = { setupRequired: boolean; user: User | null; oidcEnabled: boolean };
export type Project = { id: string; name: string; description: string; role: 'OWNER' | 'EDITOR' | 'READER'; createdAt: string; updatedAt: string; _count: { environments: number } };
export type Environment = { id: string; projectId: string; name: string; ownerOnlyWrites: boolean; createdAt: string; updatedAt: string; _count: { secrets: number } };
export type Secret = { id: string; name: string; environmentId: string; createdAt: string; updatedAt: string; revision: number; rotatedAt: string; rotationDays: number | null; expiresAt: string | null };

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); this.name = 'ApiError'; }
}

export async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'X-EnvVault-Request': '1' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`/api${path}`, {
    method, headers, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = await response.json();
      if (typeof payload.message === 'string') message = payload.message;
      else if (Array.isArray(payload.message)) message = payload.message.join(' ');
    } catch { /* The reverse proxy can return a non-JSON response. */ }
    throw new ApiError(response.status, message);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}

export function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Could not reach EnvVault. Check the service and try again.';
}
