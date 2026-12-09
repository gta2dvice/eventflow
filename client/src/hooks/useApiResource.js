import { useEffect, useState } from 'react';
import { api, getError } from '../services/api.js';

export function useApiResource(path) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState({ data: null, error: '', loading: true });
    api.get(path, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ data, error: '', loading: false }); })
      .catch((error) => {
        if (!controller.signal.aborted) setState({ data: null, error: getError(error).message, loading: false });
      });
    return () => controller.abort();
  }, [path, attempt]);

  return { ...state, retry: () => setAttempt((value) => value + 1) };
}
