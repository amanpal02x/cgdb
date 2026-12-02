const rawBase = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").trim();
export const API_BASE = rawBase.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  if (!path.startsWith("/")) {
    return `${API_BASE}/${path}`;
  }
  return `${API_BASE}${path}`;
}
