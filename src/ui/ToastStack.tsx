import { CloseIcon } from "./Icons";

export type ToastTone = "volt" | "cyan" | "mint" | "coral";

export interface ToastItem {
    id: string;
    message: string;
    tone: ToastTone;
}

interface ToastStackProps {
    toasts: ToastItem[];
    onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
    if (toasts.length === 0) {
        return null;
    }

    return (
        <div
            className="toast-stack"
            role="status"
            aria-live="polite"
            aria-label="Notifications"
        >
            {toasts.map((toast) => (
                <div
                    key={toast.id}
                    className={`toast-item tone-${toast.tone}`}
                >
                    <span className="toast-dot" aria-hidden="true" />
                    <span className="toast-message">{toast.message}</span>
                    <button
                        type="button"
                        className="toast-close"
                        aria-label="Dismiss notification"
                        onClick={() => onDismiss(toast.id)}
                    >
                        <CloseIcon width={14} height={14} />
                    </button>
                </div>
            ))}
        </div>
    );
}
