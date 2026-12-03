import { API_URL } from '../config';
import { TokenStore } from './tokenStore';

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`HTTP ${status}`);
  }
}

type Fetch = typeof fetch;

export class ApiClient {
  private refreshing: Promise<boolean> | null = null;

  constructor(
    private store: TokenStore,
    private baseUrl: string = API_URL,
    private fetchFn: Fetch = (...a) => fetch(...a),
  ) {}

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res = await this.send(method, path, body);
    if (res.status === 401 && (await this.store.get())) {
      if (await this.refresh()) {
        res = await this.send(method, path, body);
      }
    }
    const data = await parse(res);
    if (!res.ok) throw new ApiError(res.status, data);
    return data as T;
  }

  url(path: string): string {
    return /^https?:/.test(path) ? path : this.baseUrl + path;
  }
  async accessToken(): Promise<string | null> {
    return (await this.store.get())?.accessToken ?? null;
  }
  socketUrl(): string {
    if (/^https?:/.test(this.baseUrl)) return this.baseUrl.replace(/^http/, 'ws') + '/ws';
    const loc = (globalThis as { location?: { protocol: string; host: string } }).location;
    return loc ? `${loc.protocol === 'https:' ? 'wss' : 'ws'}://${loc.host}${this.baseUrl}/ws` : this.baseUrl + '/ws';
  }

  // XMLHttpRequest, not fetch, because only it reports upload progress.
  async upload<T>(path: string, form: FormData, onProgress?: (fraction: number) => void): Promise<T> {
    const token = await this.accessToken();
    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', this.baseUrl + path);
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress?.(e.loaded / e.total);
      };
      xhr.onerror = () => reject(new ApiError(0, null));
      xhr.onload = () => {
        let data: unknown;
        try {
          data = xhr.responseText ? JSON.parse(xhr.responseText) : undefined;
        } catch {
          data = xhr.responseText;
        }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data as T);
        else reject(new ApiError(xhr.status, data));
      };
      xhr.send(form);
    });
  }

  get<T>(path: string) {
    return this.request<T>('GET', path);
  }
  post<T>(path: string, body?: unknown) {
    return this.request<T>('POST', path, body);
  }
  put<T>(path: string, body?: unknown) {
    return this.request<T>('PUT', path, body);
  }
  delete<T>(path: string) {
    return this.request<T>('DELETE', path);
  }

  private async send(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const tokens = await this.store.get();
    if (tokens) headers.Authorization = `Bearer ${tokens.accessToken}`;
    return this.fetchFn(this.baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  // Shared promise: parallel 401s trigger one refresh, since refresh tokens rotate.
  private refresh(): Promise<boolean> {
    if (!this.refreshing) {
      this.refreshing = this.doRefresh().finally(() => {
        this.refreshing = null;
      });
    }
    return this.refreshing;
  }

  private async doRefresh(): Promise<boolean> {
    const tokens = await this.store.get();
    if (!tokens) return false;
    try {
      const res = await this.fetchFn(this.baseUrl + '/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if (!res.ok) {
        await this.store.clear();
        return false;
      }
      const data = (await res.json()) as { token: string; refreshToken: string };
      await this.store.set({
        accessToken: data.token,
        refreshToken: data.refreshToken,
      });
      return true;
    } catch {
      await this.store.clear();
      return false;
    }
  }
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
