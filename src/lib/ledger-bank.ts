// Ledger bank: the bank closing sections and the balance carried forward.
export interface BankSection {
  id: string;
  date: string;
  label: string;
  opening: number;
  entries: number;
  closing: number;
}

export function closeSection(opening: number, entries: number): number {
  return Math.round((opening + entries) * 100) / 100;
}

/** Closing of one section opens the next. */
export function chainSections(sections: BankSection[]): BankSection[] {
  let carried = 0;
  return sections.map((section) => {
    carried = closeSection(section.opening + carried, section.entries);
    return { ...section, closing: carried };
  });
}
