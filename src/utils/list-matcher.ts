function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function getFieldValue(obj: unknown, fieldPath: string): unknown {
  return fieldPath.split(".").reduce<unknown>((current, key) => {
    if (current === null || current === undefined) return undefined;
    if (typeof current === "object") {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

/** Texto legível: sem acento, maiúsculas, espaços colapsados. */
export function normalizeLooseText(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Texto compacto para códigos/nomes curtos (sem espaços nem símbolos). */
export function normalizeCompactText(raw: string): string {
  return normalizeLooseText(raw).replace(/\s+/g, "");
}

export function levenshtein(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, () =>
    Array<number>(cols).fill(0),
  );

  for (let i = 0; i < rows; i++) matrix[i]![0] = i;
  for (let j = 0; j < cols; j++) matrix[0]![j] = j;

  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i]![j] = Math.min(
        matrix[i - 1]![j]! + 1,
        matrix[i]![j - 1]! + 1,
        matrix[i - 1]![j - 1]! + cost,
      );
    }
  }

  return matrix[a.length]![b.length]!;
}

export interface FuzzyFieldSpec {
  path: string;
  weight: number;
  mode: "compact" | "loose";
}

export interface FuzzyMatchOptions {
  fields: FuzzyFieldSpec[];
  minScore?: number;
  minGap?: number;
}

interface ScoredCandidate {
  item: Record<string, unknown>;
  score: number;
}

function scoreCompactField(fieldValue: string, hintCompact: string): number {
  const fieldCompact = normalizeCompactText(fieldValue);
  if (!fieldCompact || !hintCompact) return 0;

  if (fieldCompact === hintCompact) return 100;

  if (fieldCompact.includes(hintCompact) && hintCompact.length >= 3) {
    const ratio = hintCompact.length / fieldCompact.length;
    return 82 + Math.min(13, ratio * 13);
  }

  if (hintCompact.includes(fieldCompact) && fieldCompact.length >= 3) {
    const ratio = fieldCompact.length / hintCompact.length;
    return 78 + Math.min(12, ratio * 12);
  }

  const distance = levenshtein(fieldCompact, hintCompact);
  const maxLen = Math.max(fieldCompact.length, hintCompact.length);
  const threshold = maxLen <= 6 ? 1 : maxLen <= 10 ? 2 : 3;
  if (distance <= threshold) {
    return Math.max(0, 72 - distance * 8);
  }

  return 0;
}

function scoreLooseField(fieldValue: string, hintLoose: string): number {
  const fieldLoose = normalizeLooseText(fieldValue);
  if (!fieldLoose || !hintLoose) return 0;

  if (fieldLoose === hintLoose) return 98;

  if (fieldLoose.includes(hintLoose) && hintLoose.length >= 3) {
    const ratio = hintLoose.length / fieldLoose.length;
    return 80 + Math.min(12, ratio * 12);
  }

  if (hintLoose.includes(fieldLoose) && fieldLoose.length >= 4) {
    const ratio = fieldLoose.length / hintLoose.length;
    return 74 + Math.min(10, ratio * 10);
  }

  const fieldCompact = normalizeCompactText(fieldValue);
  const hintCompact = normalizeCompactText(hintLoose);
  return scoreCompactField(fieldCompact, hintCompact) * 0.9;
}

function scoreField(
  fieldValue: string,
  hint: string,
  mode: "compact" | "loose",
): number {
  if (mode === "loose") {
    return scoreLooseField(fieldValue, normalizeLooseText(hint));
  }
  return scoreCompactField(fieldValue, normalizeCompactText(hint));
}

/**
 * Escolhe o item mais coerente com o hint.
 * Retorna null se nenhum candidato atinge o score mínimo ou se houver empate ambíguo.
 */
export function findBestFuzzyMatch(
  items: unknown[],
  hint: string,
  options: FuzzyMatchOptions,
): Record<string, unknown> | null {
  const trimmedHint = hint.trim();
  if (!trimmedHint) return null;

  const minScore = options.minScore ?? 70;
  const minGap = options.minGap ?? 8;
  const scored: ScoredCandidate[] = [];

  for (const raw of items) {
    const item = asRecord(raw);
    if (!item) continue;

    let bestScore = 0;
    for (const field of options.fields) {
      const value = getFieldValue(item, field.path);
      if (typeof value !== "string") continue;

      const score = scoreField(value, trimmedHint, field.mode) * field.weight;
      if (score > bestScore) bestScore = score;
    }

    if (bestScore > 0) {
      scored.push({ item, score: bestScore });
    }
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0]!;
  const second = scored[1];

  if (best.score < minScore) return null;
  if (second && best.score - second.score < minGap) return null;

  return best.item;
}
