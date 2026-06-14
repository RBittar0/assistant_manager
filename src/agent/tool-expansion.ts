/**
 * Expande o conjunto de tools candidatas com dependências comuns
 * que a análise prévia por domínio pode não incluir.
 */
export function expandRelatedTools(toolNames: string[]): string[] {
  const expanded = new Set(toolNames);

  const needsClientLookup = [
    "reservations.reschedule",
    "reservations.cancel",
    "reservations.confirm",
    "reservations.update",
  ].some((tool) => expanded.has(tool));

  if (needsClientLookup) {
    expanded.add("clients.search");
    expanded.add("clients.list");
    expanded.add("reservations.list");
  }

  if (expanded.has("reservations.reschedule")) {
    expanded.add("clients.search");
    expanded.add("reservations.list");
    expanded.add("reservations.availability");
  }

  if (expanded.has("reservations.create")) {
    expanded.add("clients.search");
    expanded.add("reservations.availability");
  }

  if (expanded.has("reservations.list")) {
    expanded.add("clients.search");
    expanded.add("clients.reservations");
  }

  if (expanded.has("coupons.deactivate")) {
    expanded.add("coupons.list");
  }

  if (expanded.has("coupons.instances")) {
    expanded.add("coupons.list");
    expanded.add("clients.list");
  }

  if (
    expanded.has("coupons.get") ||
    expanded.has("coupons.update") ||
    expanded.has("coupons.analytics")
  ) {
    expanded.add("coupons.list");
  }

  if (expanded.has("coupons.assignGroup")) {
    expanded.add("clients.list");
  }

  if (expanded.has("clients.createGroup")) {
    expanded.add("coupons.assignGroup");
  }

  if (expanded.has("coupons.assignClient")) {
    expanded.add("clients.search");
  }

  if (expanded.has("clients.update")) {
    expanded.add("clients.search");
  }

  if (expanded.has("ifood.get")) {
    expanded.add("ifood.list");
  }

  if (
    expanded.has("ifood.confirm") ||
    expanded.has("ifood.dispatch") ||
    expanded.has("ifood.cancel")
  ) {
    expanded.add("ifood.list");
    expanded.add("ifood.get");
  }

  return [...expanded];
}
