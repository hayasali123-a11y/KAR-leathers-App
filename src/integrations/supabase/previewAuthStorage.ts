// Storage for preview builds, so a preview does not share the production session.
export const previewAuthStorage = {
  getItem(key: string): string | null {
    return typeof window === "undefined" ? null : window.localStorage.getItem(`preview:${key}`);
  },
  setItem(key: string, value: string): void {
    if (typeof window !== "undefined") window.localStorage.setItem(`preview:${key}`, value);
  },
  removeItem(key: string): void {
    if (typeof window !== "undefined") window.localStorage.removeItem(`preview:${key}`);
  },
};
