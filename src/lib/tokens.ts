// Token model and helpers.
export interface Token {
  id: string;
  token_no: string;
  customer_name: string;
  status: "open" | "closed";
  amount: number;
  date: string;
}

export function openTokens(tokens: Token[]): Token[] {
  return tokens.filter((token) => token.status === "open");
}

export function closedTokens(tokens: Token[]): Token[] {
  return tokens.filter((token) => token.status === "closed");
}

export function totalAmount(tokens: Token[]): number {
  return tokens.reduce((total, token) => total + Number(token.amount || 0), 0);
}
