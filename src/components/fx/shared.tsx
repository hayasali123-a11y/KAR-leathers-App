// Shared FX helpers: formatting and rounding for money and rates.
export const FX = {
  format(value: number): string {
    return Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  },
  round(value: number): number {
    return Math.round((Number(value) || 0) * 100) / 100;
  },
  rate(label: string): number {
    return Number(label.replace(/[^0-9.]/g, "")) || 0;
  },
};

export default FX;
