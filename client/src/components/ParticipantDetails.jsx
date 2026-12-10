import { Badge, Button, Loading, Modal, Notice } from './ui.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime } from '../utils/format.js';

const confirmationLabels = { pending: 'Pending', sent: 'Sent', failed: 'Failed', unavailable: 'Unavailable',
  'not-requested': 'Not requested', 'not-recorded': 'Not recorded' };
const answerDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });

export function ParticipantStatuses({ status, confirmationStatus, emailOnly = false }) {
  return emailOnly ? <Badge tone={confirmationStatus === 'sent' ? 'green' : 'neutral'}>{confirmationLabels[confirmationStatus]}</Badge>
    : <Badge tone={status === 'confirmed' ? 'green' : 'neutral'}>{status}</Badge>;
}

function Answer({ answer }) {
  const { value, type } = answer;
  if (value == null || value === '' || (Array.isArray(value) && value.length === 0)) return <span className="muted">No answer</span>;
  if (Array.isArray(value)) return <ul className="list-disc pl-5">{value.map((item, index) => <li key={index}>{String(item)}</li>)}</ul>;
  if (type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))) return answerDate.format(new Date(value));
  return String(value);
}

export function ParticipantDetails({ eventId, registrationId, onClose }) {
  const { data, error, loading, retry } = useApiResource(`/events/${eventId}/participants/${encodeURIComponent(registrationId)}`);
  return <Modal title="Participant details" onClose={onClose}>
    {loading && <Loading label="Loading participant." />}
    {error && <div className="form-stack"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button></div>}
    {data && <div className="form-stack">
      <dl className="participant-details">
        <div><dt>Registration ID</dt><dd>{data.registrationId}</dd></div>
        <div><dt>Name</dt><dd>{data.name || '—'}</dd></div>
        <div><dt>Email</dt><dd>{data.email || '—'}</dd></div>
        <div><dt>Phone</dt><dd>{data.phone || '—'}</dd></div>
        <div><dt>Ticket category</dt><dd>{data.ticket || 'Unavailable'}</dd></div>
        <div><dt>Registered at</dt><dd>{formatDateTime(data.registeredAt)}</dd></div>
        <div><dt>Registration status</dt><dd><ParticipantStatuses status={data.status} /></dd></div>
        <div><dt>Confirmation email</dt><dd><ParticipantStatuses confirmationStatus={data.confirmationStatus} emailOnly /></dd></div>
      </dl>
      <h3 className="font-semibold">Submitted answers</h3>
      {data.answers.length ? <dl className="participant-details">
        {data.answers.map((answer) => <div key={answer.fieldId}><dt>{answer.label}</dt><dd><Answer answer={answer} /></dd></div>)}
      </dl> : <p className="muted">No answers were saved.</p>}
    </div>}
  </Modal>;
}
