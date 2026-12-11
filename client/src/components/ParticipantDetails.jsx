import { Badge, Button, Loading, Modal, Notice } from './ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime } from '../utils/format.js';

const confirmationLabels = {
  pending: 'Pending',
  sent: 'Sent',
  failed: 'Failed',
  unavailable: 'Unavailable',
  'not-requested': 'Not requested',
  'not-recorded': 'Not recorded',
};
const answerDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function ParticipantStatuses({ status, confirmationStatus, emailOnly = false }) {
  if (emailOnly) {
    const tone = confirmationStatus === 'sent' ? 'green' : confirmationStatus === 'failed' ? 'red' : 'neutral';
    return <Badge tone={tone}>{confirmationLabels[confirmationStatus] || confirmationStatus}</Badge>;
  }
  return <Badge tone={status === 'confirmed' ? 'green' : status === 'cancelled' || status === 'revoked' ? 'red' : 'neutral'}>{status}</Badge>;
}

function Answer({ answer }) {
  const { value, type } = answer;
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return <span className="muted">No answer</span>;
  if (Array.isArray(value)) {
    return (
      <ul className="list-disc pl-5 grid gap-0.5">
        {value.map((item, index) => <li key={index}>{String(item)}</li>)}
      </ul>
    );
  }
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))) {
    return answerDate.format(new Date(value));
  }
  return String(value);
}

export function ParticipantDetails({ eventId, registrationId, onClose }) {
  const { data, error, loading, retry } = useApiResource(`/events/${eventId}/participants/${encodeURIComponent(registrationId)}`);
  return (
    <Modal title="Participant details" width="wide" onClose={onClose}>
      {loading && <Loading label="Loading participant." />}
      {error && (
        <div className="form-stack">
          <Notice error>{error}</Notice>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      )}
      {data && (
        <div className="form-stack">
          <dl className="participant-details">
            <div><dt>Registration ID</dt><dd className="ef-mono">{data.registrationId}</dd></div>
            <div><dt>Name</dt><dd>{data.name || '—'}</dd></div>
            <div><dt>Email</dt><dd>{data.email || '—'}</dd></div>
            <div><dt>Phone</dt><dd>{data.phone || '—'}</dd></div>
            <div><dt>Ticket category</dt><dd>{data.ticket || 'Unavailable'}</dd></div>
            <div><dt>Registered at</dt><dd className="ef-tabular">{formatDateTime(data.registeredAt)}</dd></div>
            <div><dt>Registration status</dt><dd><ParticipantStatuses status={data.status} /></dd></div>
            <div><dt>Confirmation email</dt><dd><ParticipantStatuses confirmationStatus={data.confirmationStatus} emailOnly /></dd></div>
          </dl>

          <div className="pt-3 border-t border-slate-200 form-stack">
            <h3 className="font-bold text-sm uppercase tracking-wider muted">Submitted answers</h3>
            {data.answers.length ? (
              <dl className="participant-details participant-details-full">
                {data.answers.map((answer) => (
                  <div key={answer.fieldId} className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <dt>{answer.label}</dt>
                    <dd><Answer answer={answer} /></dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="muted text-sm">No answers were saved.</p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
