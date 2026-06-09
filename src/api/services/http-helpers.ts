export interface UrlParts {
  path?: Record<string, string | number>;
  query?: Record<string, string | number | boolean | undefined | null>;
}

export function buildUrl(template: string, parts: UrlParts = {}): string {
  let resolved = template;

  if (parts.path) {
    for (const [key, value] of Object.entries(parts.path)) {
      resolved = resolved.replace(
        `{${key}}`,
        encodeURIComponent(String(value)),
      );
    }
  }

  if (parts.query) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(parts.query)) {
      if (value !== undefined && value !== null) {
        searchParams.set(key, String(value));
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      resolved += `?${queryString}`;
    }
  }

  return resolved;
}

export function splitInput(
  input: Record<string, unknown>,
  pathKeys: string[],
  queryKeys: string[],
): {
  path: Record<string, string | number>;
  query: Record<string, string | number | boolean | undefined | null>;
  body: Record<string, unknown>;
} {
  const path: Record<string, string | number> = {};
  const query: Record<string, string | number | boolean | undefined | null> =
    {};
  const body: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(input)) {
    if (pathKeys.includes(key)) {
      path[key] = value as string | number;
    } else if (queryKeys.includes(key)) {
      query[key] = value as string | number | boolean | undefined | null;
    } else {
      body[key] = value;
    }
  }

  return { path, query, body };
}
