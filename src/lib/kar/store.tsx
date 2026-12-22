import { createContext, useContext } from "react";

export const KarStoreContext = createContext<unknown | null>(null);

export function useKarStore() {
  return useContext(KarStoreContext);
}
