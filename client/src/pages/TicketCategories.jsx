import { useState } from 'react';
import { ArrowLeft, Plus, Ticket } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, Notice } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import { dateTimeInput, formatNumber } from '../utils/format.js';

const ticketNames = new Intl.Collator('en', { sensitivity: 'accent' });

function TicketEditor({ ticket, tickets, busy, onSave, onClose, error }) {
  const [values, setValues] = useState({ name: ticket.name ?? '', description: ticket.description ?? '', capacity: ticket.capacity ?? '' });
  const [localError, setLocalError] = useState('');
  const min = Math.max(1, ticket.registered ?? 0);

  function submit(event) {
    event.preventDefault();
    const capacity = Number(values.capacity);
    const name = values.name.trim();
    if (!name || !Number.isSafeInteger(capacity) || capacity < min) {
      setLocalError(`Enter a ticket name and a whole-number capacity of at least ${min}.`);
      return;
    }
    if (tickets.some((other) => other.id !== ticket.id && ticketNames.compare(other.name, name) === 0)) {
      setLocalError('A ticket category with this name already exists.');
      return;
    }
    setLocalError('');
    onSave({ ...values, name, capacity });
  }

  return <Modal title={ticket.id ? 'Edit ticket category' : 'Add ticket category'} onClose={onClose}>
    <form className="form-stack" onSubmit={submit}>
      {(localError || error?.message) && <Notice error>{localError || error.message}</Notice>}
      <fieldset className="form-stack" disabled={busy}>
        <Field label="Name" required maxLength={120} value={values.name} error={error?.fields.name}
          onChange={(event) => setValues({ ...values, name: event.target.value })} />
        <Field label="Description" multiline rows={3} maxLength={1000} value={values.description}
          onChange={(event) => setValues({ ...values, description: event.target.value })} />
        <Field label="Capacity" type="number" min={min} max={Number.MAX_SAFE_INTEGER} step={1} required value={values.capacity} error={error?.fields.capacity}
          onChange={(event) => setValues({ ...values, capacity: event.target.value })} />
      </fieldset>
      <div className="modal-actions"><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button type="submit" loading={busy}>Save ticket</Button></div>
    </form>
  </Modal>;
}

function RegistrationSettings({ data, disabled, busy, onSave, errors }) {
  const [maxCapacity, setMax] = useState(data.maxCapacity ?? '');
  const [opens, setOpens] = useState(() => dateTimeInput(data.registrationStartsAt));
  const [closes, setCloses] = useState(() => dateTimeInput(data.registrationEndsAt));
  const [message, setMessage] = useState('');

  function submit(event) {
    event.preventDefault();
    const cap = Number(maxCapacity);
    const starts = new Date(opens === dateTimeInput(data.registrationStartsAt) && data.registrationStartsAt ? data.registrationStartsAt : opens);
    const ends = new Date(closes === dateTimeInput(data.registrationEndsAt) && data.registrationEndsAt ? data.registrationEndsAt : closes);
    if (!Number.isSafeInteger(cap) || cap < Math.max(1, data.registered)) {
      setMessage('Enter a whole-number capacity that covers all existing registrations.');
      return;
    }
    if (!(starts < ends && ends <= new Date(data.event.endsAt))) {
      setMessage('Registration must open before it closes, and close by the end of the event.');
      return;
    }
    setMessage('');
    onSave({ maxCapacity: cap, registrationStartsAt: starts.toISOString(), registrationEndsAt: ends.toISOString() });
  }

  return <form className="form-stack" onSubmit={submit}>
    {message && <Notice error>{message}</Notice>}
    <fieldset className="form-stack" disabled={disabled || busy}>
      <Field label="Maximum total registrations" type="number" min={Math.max(1, data.registered)} max={Number.MAX_SAFE_INTEGER}
        step={1} required value={maxCapacity} error={errors?.maxCapacity} onChange={(event) => setMax(event.target.value)} />
      <div className="form-grid">
        <Field label="Registration opens" type="datetime-local" required value={opens} error={errors?.registrationStartsAt} onChange={(event) => setOpens(event.target.value)} />
        <Field label="Registration closes" type="datetime-local" required value={closes} max={dateTimeInput(data.event.endsAt)}
          error={errors?.registrationEndsAt} onChange={(event) => setCloses(event.target.value)} />
      </div>
    </fieldset>
    <p className="field-hint">Times use your browser's time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
    {!disabled && <div><Button type="submit" loading={busy}>Save registration settings</Button></div>}
  </form>;
}

function TicketManager({ initial, path }) {
  const [data, setData] = useState(initial);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState('');
  const toast = useToast();
  const { event, tickets, registrationStatus } = data;
  const cancelled = event.publishingStatus === 'cancelled';

  async function change(key, operation, message) {
    setBusy(key);
    setError(null);
    try {
      setData(await operation());
      setEditing(null);
      setDeleting(null);
      toast(message);
    } catch (failure) {
      setError({ key, ...getError(failure) });
    } finally {
      setBusy('');
    }
  }

  function manualRegistration() {
    const opening = registrationStatus !== 'open';
    const action = opening ? 'open-registration' : 'close-registration';
    return change('manual', async () => {
      const { registrationState, registrationStatus } = await api.patch(`${path}/publishing`, { action });
      return { ...data, registrationState, registrationStatus };
    }, opening ? 'Registration enabled.' : 'Registration closed.');
  }

  function closeDialog() {
    if (busy) return;
    setEditing(null);
    setDeleting(null);
    setError(null);
  }

  return <>
    <Button to="/events" variant="ghost" className="mb-3"><ArrowLeft size={16} /> My Events</Button>
    <div className="page-heading"><div><h1>Ticket Categories</h1><p>{event.name}</p></div><EventStatuses publishingStatus={event.publishingStatus} registrationState={data.registrationState} /></div>
    <EventLinks id={event.id} current="tickets" />
    {cancelled && <Notice>This cancelled event's tickets are read-only.</Notice>}
    {error && !editing && !deleting && <Notice error>{error.message}</Notice>}
    <Card className="settings-card form-stack mb-4">
      <div className="section-heading"><div><h2>Registration settings</h2><p className="field-hint">{data.maxCapacity == null ? 'Event capacity unset' : `${formatNumber(data.maxCapacity)} total capacity`} · {formatNumber(data.registered)} registered · {formatNumber(data.remaining)} seats remaining</p></div></div>
      <RegistrationSettings data={data} disabled={cancelled} busy={Boolean(busy)} errors={error?.key === 'settings' ? error.fields : undefined}
        onSave={(input) => change('settings', () => api.patch(`${path}/registration-settings`, input), 'Registration settings saved.')} />
      {!cancelled && <div><Button variant="secondary" disabled={Boolean(busy) || (registrationStatus !== 'open' && event.publishingStatus !== 'published')} onClick={manualRegistration}>
        {registrationStatus === 'open' ? 'Close registrations' : 'Open registrations'}
      </Button></div>}
      {!cancelled && event.publishingStatus !== 'published' && <p className="field-hint">Publish the event to enable registrations.</p>}
    </Card>
    <Card className="settings-card form-stack">
      <div className="section-heading"><h2>Free ticket categories</h2>{!cancelled && <Button disabled={Boolean(busy)} onClick={() => { setError(null); setEditing({}); }}><Plus size={17} /> Add category</Button>}</div>
      {!tickets.length && <EmptyState title="No ticket categories" icon={Ticket}>Add a free ticket category to make seats available.</EmptyState>}
      {tickets.map((ticket) => <div key={ticket.id} className="rounded-lg border border-slate-200 p-3 form-stack">
        <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold break-words min-w-0">{ticket.name}</h3><Badge tone={ticket.active ? 'green' : 'neutral'}>{ticket.active ? 'Active' : 'Inactive'}</Badge></div>
        {ticket.description && <p className="muted break-words">{ticket.description}</p>}
        <p className="field-hint">{formatNumber(ticket.capacity)} capacity · {formatNumber(ticket.registered)} registered · {formatNumber(ticket.remaining)} category seats left · {formatNumber(ticket.available)} available within event limit</p>
        {!cancelled && <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={Boolean(busy)} onClick={() => { setError(null); setEditing(ticket); }}>Edit</Button>
          <Button variant="ghost" disabled={Boolean(busy)} onClick={() => change('status', () => api.patch(`${path}/tickets/${ticket.id}`, { active: !ticket.active }), ticket.active ? 'Ticket deactivated.' : 'Ticket activated.')}>
            {ticket.active ? 'Deactivate' : 'Activate'}
          </Button>
          {ticket.registered === 0 && <Button variant="ghost" disabled={Boolean(busy)} onClick={() => { setError(null); setDeleting(ticket); }}>Delete</Button>}
        </div>}
      </div>)}
    </Card>
    {editing && <TicketEditor ticket={editing} tickets={tickets} busy={Boolean(busy)} onClose={closeDialog} error={error}
      onSave={(input) => change('ticket', () => editing.id ? api.patch(`${path}/tickets/${editing.id}`, input) : api.post(`${path}/tickets`, input), 'Ticket saved.')} />}
    {deleting && <Modal title="Delete ticket category?" onClose={closeDialog}>
      <p className="muted">Remove {deleting.name} from this event.</p>
      {error && <Notice error>{error.message}</Notice>}
      <div className="modal-actions"><Button variant="secondary" disabled={Boolean(busy)} onClick={closeDialog}>Keep ticket</Button>
        <Button loading={Boolean(busy)} onClick={() => change('delete', () => api.delete(`${path}/tickets/${deleting.id}`), 'Ticket deleted.')}>Delete ticket</Button></div>
    </Modal>}
  </>;
}

function LoadTickets({ eventId }) {
  const path = `/events/${eventId}`;
  const { data, loading, error, retry } = useApiResource(`${path}/tickets`);
  if (loading) return <Loading label="Loading ticket categories." />;
  if (error) return <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button><Button to="/events" variant="ghost">Back to My Events</Button></div>;
  return <TicketManager initial={data} path={path} />;
}

export function TicketCategories() {
  const { eventId } = useParams();
  return <LoadTickets key={eventId} eventId={eventId} />;
}
