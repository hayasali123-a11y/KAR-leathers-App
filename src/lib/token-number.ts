// Token numbering: the next number for a day.
export function nextTokenNumber(last: number, date: string): string {
  return `T-${String(last + 1).padStart(4, "0")}-${date.slice(5, 7)}`;
}

export function parseTokenNumber(token: string): number {
  const match = token.match(/T-(\d+)/);
  return match ? Number(match[1]) : 0;
}
