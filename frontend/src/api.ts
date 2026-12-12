const API_URL_STORAGE_KEY = 'star_stream_api_url';
const TOKEN_STORAGE_KEY = 'star_stream_token';

export function getApiBaseUrl(): string {
  const saved = localStorage.getItem(API_URL_STORAGE_KEY);
  if (saved && saved.trim()) return saved.trim().replace(/\/$/, '');
  const protocol = window.location.protocol;
  const isTauri =
    protocol === 'tauri:' ||
    protocol === 'file:' ||
    window.location.hostname === 'tauri.localhost' ||
    '__TAURI_INTERNALS__' in window;
  if (isTauri) {
    return 'http://localhost:4000';
  }
  if (protocol === 'capacitor:') {
    return 'http://10.0.2.2:4000';
  }
  return '';
}

export function setApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/$/, '');
  if (!cleaned) {
    localStorage.removeItem(API_URL_STORAGE_KEY);
  } else {
    localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
  }
}

export function getWsUrl(): string {
  const base = getApiBaseUrl();
  if (base) {
    return base.replace(/^http/, 'ws') + '/ws';
  }
  const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProto}//${window.location.host}/ws`;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const base = getApiBaseUrl();
  const token = getToken();
  const headers = new Headers(options.headers || {});

  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const method = (options.method || 'GET').toUpperCase();
  const maxAttempts = method === 'GET' ? 3 : 2;
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, {
        ...options,
        headers,
      });

      // Geçici 502/503/504 proxy hatasında kısa bekleyip otomatik tekrar dene
      if ((res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
        continue;
      }

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json().catch(() => ({}))
        : {};

      if (!res.ok) {
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          throw new Error(`Sunucu geçici olarak yanıt vermedi (${res.status}). Lütfen tekrar deneyin.`);
        }
        throw new Error((data as { error?: string }).error || `Sunucu hatası (${res.status})`);
      }
      return data as T;
    } catch (err) {
      lastError =
        err instanceof Error
          ? err
          : new Error('Sunucuya bağlanılamadı. İnternet veya sunucu bağlantısını kontrol edin.');
      // Ağ kopması (Failed to fetch) durumunda kısa bekleyip yeniden dene
      const isNetworkErr =
        lastError.message.includes('Failed to fetch') ||
        lastError.message.includes('NetworkError') ||
        lastError.message.includes('Load failed');
      if (isNetworkErr && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
        continue;
      }
      throw lastError;
    }
  }

  throw lastError || new Error('Sunucu bağlantı hatası.');
}
