import { useEffect, useId, useRef } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react';

export function BrandMark({ size = 20 }) {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <rect x="3" y="4" width="18" height="16" rx="4" stroke="currentColor" strokeWidth="2.1" />
        <path d="M3 9.5H21" stroke="currentColor" strokeWidth="2.1" />
        <path d="M8 2.5V5.5M16 2.5V5.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
        <rect x="7" y="13" width="4" height="4" rx="1" fill="currentColor" />
        <path d="M14 15H17.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function Brand({ to = '/', compact = false }) {
  return (
    <Link to={to} className="brand" aria-label="EventFlow home">
      <BrandMark size={compact ? 18 : 20} />
      <span className="brand-wordmark">Event<span className="brand-accent">Flow</span></span>
    </Link>
  );
}

export function Button({ children, to, variant = 'primary', size = 'md', loading = false, disabled = false, className = '', ...props }) {
  const sizeClass = size === 'sm' ? 'button-sm' : size === 'lg' ? 'button-lg' : '';
  const classes = `button button-${variant} ${sizeClass} ${className}`.trim();
  if (to) return <Link to={to} className={classes} {...props}>{children}</Link>;
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading && <LoaderCircle size={16} className="spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, multiline = false, as, className = '', ...props }) {
  const id = useId();
  const Element = as ?? (multiline ? 'textarea' : 'input');
  const isSelect = Element === 'select';
  const inputClass = `input ${isSelect ? 'input-select' : ''} ${className}`.trim();
  return (
    <div className="field">
      <label htmlFor={id}>
        <span>{label}</span>
        {props.required && <span className="required-mark" aria-hidden="true"> *</span>}
      </label>
      <Element
        {...props}
        id={id}
        className={inputClass}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || hint ? `${id}-help` : undefined}
      />
      {(error || hint) && (
        <p id={`${id}-help`} className={error ? 'field-error' : 'field-hint'}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

export function Card({ children, className = '', ...props }) {
  return <section className={`card ${className}`.trim()} {...props}>{children}</section>;
}

export function PageHeader({ backTo, backLabel, title, subtitle, badges, actions }) {
  return (
    <div className="page-header">
      {backTo && (
        <div className="page-breadcrumb">
          <Link to={backTo} className="breadcrumb-link">{backLabel}</Link>
        </div>
      )}
      <div className="page-heading">
        <div className="page-heading-main">
          <div className="page-heading-title-row">
            <h1>{title}</h1>
            {badges}
          </div>
          {subtitle && <p className="page-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="page-heading-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({ label, value, note, icon: Icon, tone = 'indigo', action }) {
  return (
    <Card className="metric">
      <div className="metric-head">
        {Icon && <span className={`metric-icon tone-${tone}`} aria-hidden="true"><Icon size={18} /></span>}
        <h2>{label}</h2>
      </div>
      <strong className="ef-tabular">{value}</strong>
      {(note || action) && (
        <div className="metric-foot">
          {note && <p>{note}</p>}
          {action}
        </div>
      )}
    </Card>
  );
}

export function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`badge badge-${tone} ${className}`.trim()}>{children}</span>;
}

export function EmptyState({ icon: Icon = CalendarDays, title, children, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true"><Icon size={20} /></span>
      <p className="empty-title">{title}</p>
      {children && <p className="empty-copy">{children}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  );
}

const noticeIcons = {
  error: CircleAlert,
  success: CheckCircle2,
  warning: TriangleAlert,
  info: Info,
};

export function Notice({ children, error = false, tone, className = '' }) {
  const resolvedTone = tone || (error ? 'error' : 'info');
  const Icon = noticeIcons[resolvedTone] || Info;
  const isAlert = resolvedTone === 'error' || resolvedTone === 'warning';
  return (
    <div
      className={`notice notice-${resolvedTone} ${className}`.trim()}
      role={isAlert ? 'alert' : 'status'}
    >
      <Icon size={18} className="notice-icon" aria-hidden="true" />
      <div className="notice-body">{children}</div>
    </div>
  );
}

export function Loading({ label = 'Loading EventFlow…' }) {
  return (
    <div className="loading-page" role="status">
      <LoaderCircle size={20} className="spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Modal({ title, children, onClose, width = 'default' }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`modal ${width === 'wide' ? 'modal-wide' : ''}`.trim()}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
    >
      <div className="modal-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
          <X size={18} />
        </button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}

export function Avatar({ organization, size = '' }) {
  const initials = (organization?.name || 'EF')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] || '')
    .join('');
  return (
    <span className={`avatar ${size}`.trim()} aria-hidden="true">
      {organization?.logoUrl ? <img src={organization.logoUrl} alt="" /> : initials}
    </span>
  );
}
