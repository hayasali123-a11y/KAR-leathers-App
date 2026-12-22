// Effects helpers: safe side effects inside render (idempotent guards).
export function once<T>(factory: () => T): () => T {
  let value: T | undefined;
  let done = false;
  return () => {
    if (!done) {
      value = factory();
      done = true;
    }
    return value as T;
  };
}
