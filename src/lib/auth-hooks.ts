export function useSession() {
  return { session: null, loading: false } as const;
}
