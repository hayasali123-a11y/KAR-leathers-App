// Ticket printing: the label for a token or a stock slip.
export interface TicketData {
  title: string;
  lines: string[];
}

export function ticketText(ticket: TicketData, widthChars = 32): string[] {
  return [ticket.title, "".repeat(Math.max(0, widthChars - ticket.title.length)), ...ticket.lines];
}
