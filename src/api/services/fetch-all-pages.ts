import type { DionisioClient } from "../dionisio-client.js";

export interface PaginatedResponse {
  total?: number;
  limit?: number;
  offset?: number;
  items?: unknown[];
}

const DEFAULT_PAGE_SIZE = 100;

/**
 * Busca todas as páginas de um endpoint paginado e devolve items mesclados.
 * Se a API ignorar limit/offset e devolver tudo de uma vez, para após a 1ª página.
 */
export async function fetchAllPages(
  client: DionisioClient,
  buildPath: (offset: number, limit: number) => string,
  pageSize = DEFAULT_PAGE_SIZE,
): Promise<PaginatedResponse> {
  const allItems: unknown[] = [];
  let offset = 0;
  let total: number | undefined;

  while (true) {
    const page = await client.get<PaginatedResponse>(
      buildPath(offset, pageSize),
    );
    const items = page.items ?? [];

    if (total === undefined && typeof page.total === "number") {
      total = page.total;
    }

    allItems.push(...items);

    if (items.length === 0) break;
    if (total !== undefined && allItems.length >= total) break;
    if (items.length < pageSize) break;

    offset += items.length;
  }

  return {
    total: total ?? allItems.length,
    items: allItems,
    limit: pageSize,
    offset: 0,
  };
}
