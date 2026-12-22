import { useEffect, useState } from 'react';

export function usePublicData<T>(
  load: (year: number, filter: string, signal: AbortSignal) => Promise<T>,
  year: number,
  filter = '',
) {
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setData(null);
    setFailed(false);
    load(year, filter, signal).then(result => {
      if (!signal.aborted) setData(result);
    }).catch(() => { if (!signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [load, year, filter, revision]);
  return { data, failed, retry: () => setRevision(n => n + 1) };
}
