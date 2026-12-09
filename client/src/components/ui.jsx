import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CircleAlert, LoaderCircle, X } from 'lucide-react';

export function Brand({ to = '/' }) {
  return (
    <Link to={to} className="brand" aria-label="EventFlow home">
      <span className="brand-mark"><CalendarDays size={20} strokeWidth={2.3} /></span>
      <span>Event<span className="brand-accent">Flow</span></span>
    </Link>
  );
}

export function Button({ children, to, variant = 'primary', loading = false, disabled = false, className = '', ...props }) {
  const classes = `button button-${variant} ${className}`;
  if (to) return <Link to={to} className={classes} {...props}>{children}</Link>;
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle size={17} className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, multiline = false, as, ...props }) {
  const id = useId();
  const Element = as ?? (multiline ? 'textarea' : 'input');
  return (
    <div className="field">
      <label htmlFor={id}>{label}{props.required && <span className="required-mark" aria-hidden="true"> *</span>}</label>
      <Element {...props} id={id} className="input" aria-invalid={Boolean(error)} aria-describedby={error || hint ? id + '-help' : undefined} />
      {(error || hint) && <p id={id + '-help'} className={error ? 'field-error' : 'field-hint'}>{error || hint}</p>}
    </div>
  );
}

export function Card({ children, className = '', ...props }) {
  return <section className={`card ${className}`} {...props}>{children}</section>;
}

export function Badge({ children, tone = 'neutral' }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function EmptyState({ icon: Icon = CalendarDays, title, children }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon size={21} /></span>
      <p className="empty-title">{title}</p>
      {children && <p>{children}</p>}
    </div>
  );
}

export function Notice({ children, error = false }) {
  return <div className={`notice ${error ? 'notice-error' : ''}`} role={error ? 'alert' : 'status'}><CircleAlert size={18} /><div>{children}</div></div>;
}

export function Loading({ label = 'Loading EventFlow…' }) {
  return <div className="loading-page" role="status"><LoaderCircle size={22} className="spin" />{label}</div>;
}

export function Modal({ title, children, onClose }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="modal" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>
      </div>
      {children}
    </dialog>
  );
}

export function Avatar({ organization, size = '' }) {
  const initials = organization.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('');
  return (
    <span className={`avatar ${size}`} aria-hidden="true">
      {organization.logoUrl ? <img src={organization.logoUrl} alt="" /> : initials}
    </span>
  );
}
