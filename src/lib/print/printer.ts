export type TicketDoc = { lines: Line[] };

export type Line = { t: string };

export type PaperWidth = 58 | 80;

export function docToHtml() {
  return "";
}

export function getSettings() {
  return { paper: 80 as PaperWidth };
}
