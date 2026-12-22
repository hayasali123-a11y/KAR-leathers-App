// Customers and their contact details.
export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  opening_balance: number;
  active: boolean;
}

export function searchCustomers(customers: Customer[], query: string): Customer[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return customers;
  return customers.filter((customer) =>
    customer.name.toLowerCase().includes(needle) || customer.phone.toLowerCase().includes(needle),
  );
}

export function openingBalance(customer: Customer): number {
  return Math.max(0, Number(customer.opening_balance || 0));
}
