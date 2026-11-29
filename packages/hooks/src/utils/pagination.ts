export interface PaginatedResult<T> extends Array<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function createPaginatedResult<T>(
  items: T[],
  meta?: { page?: number; limit?: number; total?: number },
): PaginatedResult<T> {
  const page = meta?.page ?? 1;
  const limit = meta?.limit ?? (items.length || 20);
  const total = meta?.total ?? items.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const result = [...items] as PaginatedResult<T>;
  result.items = items;
  result.total = total;
  result.page = page;
  result.limit = limit;
  result.totalPages = totalPages;
  return result;
}

export function buildQueryString(
  params?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!params) return "";
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      query.set(key, String(value));
    }
  }
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}
