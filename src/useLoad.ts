import { useCallback, useEffect, useRef, useState } from "react";

/** Loads data when a screen opens. `load` must be stable (wrap it in useCallback). */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const run = ++latest.current;
    setError(undefined);
    try {
      const result = await load();
      if (run === latest.current) setData(() => result);
    } catch (e) {
      if (run === latest.current) setError(e instanceof Error ? e.message : "Could not load.");
    }
  }, [load]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, reload };
}
