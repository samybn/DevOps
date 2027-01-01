import { useState } from 'react';

/** Exécute une écriture (POST, PATCH…) avec états « en cours », succès et erreur. */
export function useAction(apresSucces?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>, message?: string) => {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await action();
      setSuccess(message ?? null);
      apresSucces?.();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inattendue.');
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { run, busy, error, success };
}
