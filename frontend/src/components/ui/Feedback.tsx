export function Loading() {
  return <p className="text-body-sm text-app-text-secondary">Chargement…</p>;
}

interface AlertProps {
  type?: 'error' | 'success' | 'warning';
  message: string | null;
}

const styles = {
  error: 'bg-decision-ajourne-bg text-decision-ajourne-text',
  success: 'bg-decision-admis-bg text-decision-admis-text',
  warning: 'bg-decision-corrections-bg text-decision-corrections-text',
};

export function Alert({ type = 'error', message }: AlertProps) {
  if (!message) return null;
  return (
    <div
      role={type === 'error' ? 'alert' : 'status'}
      className={`w-full p-3 rounded-field text-body-sm ${styles[type]}`}
    >
      {message}
    </div>
  );
}
