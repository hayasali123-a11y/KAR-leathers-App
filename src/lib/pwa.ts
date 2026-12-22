// PWA helpers: install prompt and offline status.
export function isStandalone(): boolean {
  return typeof window !== "undefined" && ("standalone" in window.navigator || window.matchMedia("(display-mode: standalone)").matches);
}

export function beforeInstallPrompt(): Promise<Event | null> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(null);
      return;
    }
    const handler = (event: Event) => {
      window.removeEventListener("beforeinstallprompt", handler);
      resolve(event);
    };
    window.addEventListener("beforeinstallprompt", handler);
    setTimeout(() => {
      window.removeEventListener("beforeinstallprompt", handler);
      resolve(null);
    }, 5000);
  });
}
