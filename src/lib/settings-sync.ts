// Settings sync: the settings that can be edited and stored.
export interface Settings {
  shop_name: string;
  default_gst: number;
  low_stock_threshold: number;
}

export const DEFAULT_SETTINGS: Settings = {
  shop_name: "K.A.R. Leathers (P) Ltd.",
  default_gst: 18,
  low_stock_threshold: 5,
};

export function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  return { ...base, ...patch };
}
