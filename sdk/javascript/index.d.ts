export interface Secret { name: string; value: string }
export interface ClientOptions { url: string; token: string; timeoutMs?: number }
export class EnvVaultError extends Error { readonly status?: number; constructor(message: string, status?: number) }
export class EnvVaultClient {
  constructor(options: ClientOptions);
  static fromEnv(env?: Record<string, string | undefined>): EnvVaultClient;
  getSecrets(): Promise<Secret[]>;
  getEnvironment(): Promise<Record<string, string>>;
}
