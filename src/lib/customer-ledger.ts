export type LedgerCustomer = {
  id: string;
  name: string;
  phone?: string | null;
  town?: string | null;
};

export type CustomerLink = {
  customer_id?: string | null;
  customer_name?: string | null;
};

export type CustomerLedgerRow = {
  id: string;
  name: string;
  phone: string | null;
  pos: number;
  tokens: number;
  other: number;
  total: number;
  entries: number;
};

export type CustomerLedgerCsvEntry = CustomerLink & {
  kind: "expense" | "purchase" | "income";
  entry_date: string;
  category: string | null;
  description: string;
  payment_method: string | null;
  amount: number;
  payment_status?: "pending" | "paid" | "partial" | null;
  vendor: string | null;
  notes: string | null;
};

/** Resolve a linked entry's readable name, including rows that only have the customer id. */
export function entryCustomerName(entry: CustomerLink, customers: LedgerCustomer[]): string | null {
  if (entry.customer_name?.trim()) return entry.customer_name;
  if (entry.customer_id) return customers.find((c) => c.id === entry.customer_id)?.name ?? null;
  return null;
}

/** A customer-id filter is exact; a legacy name filter must not merge same-name customers. */
export function entryMatchesCustomer(entry: CustomerLink, selected: string): boolean {
  if (selected === "all") return true;
  if (entry.customer_id) return entry.customer_id === selected;
  return (entry.customer_name ?? "") === selected;
}

export function buildCustomerEntryCsvRows(
  entries: CustomerLedgerCsvEntry[],
  customers: LedgerCustomer[],
  paidAmount: (entry: CustomerLedgerCsvEntry) => number,
): (string | number)[][] {
  return [
    [
      "Date",
      "Type",
      "Category",
      "Description",
      "Customer",
      "Vendor",
      "Payment",
      "Amount",
      "Paid",
      "Status",
      "Notes",
    ],
    ...entries.map((entry) => [
      entry.entry_date,
      entry.kind,
      entry.category ?? "",
      entry.description,
      entryCustomerName(entry, customers) ?? "",
      entry.vendor ?? "",
      entry.payment_method ?? "cash",
      entry.amount ?? 0,
      paidAmount(entry),
      entry.kind === "purchase"
        ? entry.payment_status === "paid"
          ? "paid"
          : entry.payment_status === "partial"
            ? "part paid"
            : "pending payment"
        : "",
      (entry.notes ?? "").replaceAll("\r", " ").replaceAll("\n", " "),
    ]),
  ];
}

export function buildCustomerLedgers(
  customers: LedgerCustomer[],
  sales: (CustomerLink & { total: number })[],
  tokens: (CustomerLink & { amount: number })[],
  entries: (CustomerLink & { kind: "expense" | "purchase" | "income"; amount: number })[],
): CustomerLedgerRow[] {
  const rows = new Map<string, CustomerLedgerRow>();
  const keyFor = (id?: string | null, name?: string | null) =>
    id
      ? `id:${id}`
      : `name:${String(name ?? "Walk-in")
          .trim()
          .toLowerCase()}`;
  const rowFor = (id?: string | null, name?: string | null) => {
    const customer = id ? customers.find((c) => c.id === id) : undefined;
    const resolvedName = customer?.name ?? name;
    const key = keyFor(customer?.id ?? id, resolvedName);
    const existing = rows.get(key);
    if (existing) return existing;
    const row: CustomerLedgerRow = {
      id: customer?.id ?? id ?? key,
      name: resolvedName ?? "Walk-in",
      phone: customer?.phone ?? null,
      pos: 0,
      tokens: 0,
      other: 0,
      total: 0,
      entries: 0,
    };
    rows.set(key, row);
    return row;
  };

  for (const sale of sales) {
    // Credit bills count when collected: each collection is a customer-linked
    // income entry, so counting the bill here too would double the same money.
    if ((sale as { payment_method?: string | null }).payment_method === "credit") continue;
    const name = entryCustomerName(sale, customers);
    if (!sale.customer_id && !name) continue;
    rowFor(sale.customer_id, name).pos += Number(sale.total) || 0;
  }
  for (const token of tokens) {
    const name = entryCustomerName(token, customers);
    if (!token.customer_id && !name) continue;
    rowFor(token.customer_id, name).tokens += Number(token.amount) || 0;
  }
  for (const entry of entries.filter((e) => e.kind === "income")) {
    const name = entryCustomerName(entry, customers);
    if (!entry.customer_id && !name) continue;
    const row = rowFor(entry.customer_id, name);
    row.other += Number(entry.amount) || 0;
    row.entries += 1;
  }
  return [...rows.values()]
    .map((row) => ({ ...row, total: row.pos + row.tokens + row.other }))
    .sort((a, b) => b.total - a.total || (a.name ?? "").localeCompare(b.name ?? ""));
}
