import { createContext, useContext, useEffect, useState } from 'react';
import { CheckCircle2, CircleAlert, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const Icon = toast?.kind === 'error' ? CircleAlert : CheckCircle2;
  return (
    <ToastContext.Provider value={(message, kind = 'success') => setToast({ message, kind })}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast">
            <Icon size={19} className={toast.kind === 'error' ? 'text-red-600' : 'text-emerald-600'} />
            <span>{toast.message}</span>
            <button className="icon-button" type="button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={17} /></button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
