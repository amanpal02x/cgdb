const rawBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';
export const API_BASE = rawBase.replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (!path.startsWith('/')) {
    return `${API_BASE}/${path}`;
  }
  return `${API_BASE}${path}`;
}
