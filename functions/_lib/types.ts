
export type Role = 'owner' | 'admin' | 'editor' | 'viewer';

export interface D1Stmt {
  bind(...values: unknown[]): D1Stmt;
  first<T = any>(): Promise<T | null>;
  all<T = any>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

export interface D1 {
  prepare(sql: string): D1Stmt;
}


export interface Env {
  DB: D1;
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  OWNER_GITHUB_LOGIN: string;

  GITHUB_APP_ID?: string;
  GITHUB_APP_INSTALLATION_ID?: string;
  GITHUB_APP_PRIVATE_KEY_B64?: string;
  GITHUB_REPO?: string;
  GITHUB_BRANCH?: string;

  RATE_LIMIT_SALT?: string;
  RESEND_API_KEY?: string;
  NOTIFY_TO?: string;
  NOTIFY_FROM?: string;
  PAGES_CMS_URL?: string;
}


export interface Ctx {
  request: Request;
  env: Env;
  params: Record<string, string>;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  waitUntil(promise: Promise<unknown>): void;
}

export interface User {
  id: number;
  github_id: number | null;
  github_login: string;
  display_name: string | null;
  avatar_url: string | null;
  role: Role;
  status: 'active' | 'suspended' | 'revoked';
  created_at: string;
  last_login_at: string | null;
  last_active_at: string | null;
}
