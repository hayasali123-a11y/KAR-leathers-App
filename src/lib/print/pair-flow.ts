// Printer pairing: the steps from choosing a device to sending a page.
export interface PrinterDevice {
  name: string;
  id: string;
}

export const PAIR_STEPS = ["Open Bluetooth settings", "Choose the printer", "Allow the connection"] as const;

export function describePrinter(device: PrinterDevice): string {
  return `${device.name} (${device.id})`;
}
