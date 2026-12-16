import { useEffect } from 'preact/hooks';

export interface ToastMessage {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface Props {
  toast: ToastMessage | null;
  onDismiss: () => void;
  /** Auto-dismiss delay in ms. */
  duration?: number;
}

export function Toast({ toast, onDismiss, duration = 5000 }: Props) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onDismiss, duration);
    return () => clearTimeout(t);
  }, [toast, duration, onDismiss]);

  if (!toast) return null;
  return (
    <div class="toast" role="status">
      <span class="toast-text">{toast.text}</span>
      {toast.actionLabel && toast.onAction && (
        <button
          class="toast-action"
          onClick={() => {
            toast.onAction!();
            onDismiss();
          }}
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}
