// Reference codes for the factory suite: currency, GST rates, units and stages.

export const CURRENCY = "INR";
export const CURRENCY_SYMBOL = "₹";

/** Standard GST rates used on the TN Factories Forms. */
export const GST_RATES = { "0": 0, "5": 5, "12": 12, "18": 18, "28": 28 } as const;
export type GstRate = keyof typeof GST_RATES;

/** Cess for some chemical and manufacturing items. */
export const CESS_RATES = { "0": 0, "5": 5, "18": 18 } as const;

export const MEASURE_UNITS = ["kg", "ltr", "mt", "pcs", "boxes", "bags", "roll"] as const;
export type MeasureUnit = (typeof MEASURE_UNITS)[number];

export const PAYMENT_METHODS = ["cash", "upi", "bank_transfer", "card", "credit"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Process stages from raw hides to finished leather. */
export const PROCESS_STAGES = ["raw", "crushing", "wetting", "pulping", "drying", "tanning", "retanning", "finishing"] as const;
export type ProcessStage = (typeof PROCESS_STAGES)[number];

/** Chemical ledger movement directions. */
export const LEDGER_DIRECTIONS = ["in", "out"] as const;
export type LedgerDirection = (typeof LEDGER_DIRECTIONS)[number];
