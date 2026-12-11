import { DemoFill } from '../components/DemoFill.jsx';
import { useState } from 'react';
import { ArrowLeft, Pencil, Plus, Ticket, Trash2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, Notice, PageHeader } from '../components/ui.jsx';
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

  return (
    <Modal title={ticket.id ? 'Edit ticket category' : 'Add ticket category'} onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        {(localError || error?.message) && <Notice error>{localError || error.message}</Notice>}
        <fieldset className="form-stack" disabled={busy}>
          <DemoFill onFill={() => {
            const name = ['General', 'Student', 'VIP'].find(candidate =>
              !tickets.some(other => other.id !== ticket.id && ticketNames.compare(other.name, candidate) === 0)
            ) ?? 'Guest ' + crypto.randomUUID().slice(0, 8);
            setValues({ name, description: name + ' admission', capacity: Math.max(50, min) });
            setLocalError('');
          }} />
          <Field
            label="Name"
            required
            maxLength={120}
            value={values.name}
            error={error?.fields.name}
            onChange={(event) => setValues({ ...values, name: event.target.value })}
          />
          <Field
            label="Description"
            multiline
            rows={3}
            maxLength={1000}
            value={values.description}
            onChange={(event) => setValues({ ...values, description: event.target.value })}
          />
          <Field
            label="Capacity"
            type="number"
            min={min}
            max={Number.MAX_SAFE_INTEGER}
            step={1}
            required
            value={values.capacity}
            error={error?.fields.capacity}
            onChange={(event) => setValues({ ...values, capacity: event.target.value })}
          />
        </fieldset>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button type="submit" loading={busy}>Save ticket</Button>
        </div>
      </form>
    </Modal>
  );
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

  return (
    <form className="form-stack" onSubmit={submit}>
      {message && <Notice error>{message}</Notice>}
      <fieldset className="form-stack" disabled={disabled || busy}>
        <Field
          label="Maximum total registrations"
          type="number"
          min={Math.max(1, data.registered)}
          max={Number.MAX_SAFE_INTEGER}
          step={1}
          required
          value={maxCapacity}
          error={errors?.maxCapacity}
          onChange={(event) => setMax(event.target.value)}
        />
        <div className="form-grid">
          <Field
            label="Registration opens"
            type="datetime-local"
            required
            value={opens}
            error={errors?.registrationStartsAt}
            onChange={(event) => setOpens(event.target.value)}
          />
          <Field
            label="Registration closes"
            type="datetime-local"
            required
            value={closes}
            max={dateTimeInput(data.event.endsAt)}
            error={errors?.registrationEndsAt}
            onChange={(event) => setCloses(event.target.value)}
          />
        </div>
      </fieldset>
      <p className="field-hint">Times use your browser's time zone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
      {!disabled && (
        <div>
          <Button type="submit" loading={busy}>Save registration settings</Button>
        </div>
      )}
    </form>
  );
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
  const fillPct = data.maxCapacity ? Math.min(100, Math.round((data.registered / data.maxCapacity) * 100)) : 0;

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
    return change(
      'manual',
      async () => {
        const { registrationState, registrationStatus } = await api.patch(`${path}/publishing`, { action });
        return { ...data, registrationState, registrationStatus };
      },
      opening ? 'Registration enabled.' : 'Registration closed.',
    );
  }

  function closeDialog() {
    if (busy) return;
    setEditing(null);
    setDeleting(null);
    setError(null);
  }

  return (
    <>
      <PageHeader
        backTo="/events"
        backLabel={<><ArrowLeft size={15} /> My Events</>}
        title="Ticket Categories"
        subtitle={event.name}
        badges={<EventStatuses publishingStatus={event.publishingStatus} registrationState={data.registrationState} />}
      />

      <EventLinks id={event.id} current="tickets" />
      {cancelled && <Notice tone="warning" className="mb-4">This cancelled event's tickets are read-only.</Notice>}
      {error && !editing && !deleting && <Notice error className="mb-4">{error.message}</Notice>}

      <div className="dashboard-grid items-start">
        <Card className="settings-card form-stack">
          <div className="section-heading">
            <div>
              <h2>Registration settings</h2>
              <p className="ef-tabular">
                {data.maxCapacity == null ? 'Event capacity unset' : `${formatNumber(data.maxCapacity)} total capacity`} · {formatNumber(data.registered)} registered · {formatNumber(data.remaining)} seats remaining
              </p>
            </div>
          </div>

          {data.maxCapacity != null && (
            <div className="grid gap-1.5">
              <div className="flex justify-between text-xs font-semibold muted ef-tabular">
                <span>Event seat utilization</span>
                <span>{fillPct}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${fillPct}%` }} />
              </div>
            </div>
          )}

          <RegistrationSettings
            data={data}
            disabled={cancelled}
            busy={Boolean(busy)}
            errors={error?.key === 'settings' ? error.fields : undefined}
            onSave={(input) => change('settings', () => api.patch(`${path}/registration-settings`, input), 'Registration settings saved.')}
          />

          {!cancelled && (
            <div className="pt-2 border-t border-slate-200 grid gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={Boolean(busy) || (registrationStatus !== 'open' && event.publishingStatus !== 'published')}
                  onClick={manualRegistration}
                >
                  {registrationStatus === 'open' ? 'Close registrations' : 'Open registrations'}
                </Button>
              </div>
              {event.publishingStatus !== 'published' && (
                <p className="field-hint">Publish the event to enable registrations.</p>
              )}
            </div>
          )}
        </Card>

        <Card className="settings-card form-stack">
          <div className="section-heading">
            <div>
              <h2>Free ticket categories</h2>
              <p>Allocate seats across attendee tiers.</p>
            </div>
            {!cancelled && (
              <Button size="sm" disabled={Boolean(busy)} onClick={() => { setError(null); setEditing({}); }}>
                <Plus size={16} /> Add category
              </Button>
            )}
          </div>

          {!tickets.length && (
            <EmptyState title="No ticket categories" icon={Ticket}>
              Add a free ticket category to make seats available for registration.
            </EmptyState>
          )}

          <div className="grid gap-3">
            {tickets.map((ticket) => {
              const tierPct = ticket.capacity ? Math.min(100, Math.round((ticket.registered / ticket.capacity) * 100)) : 0;
              return (
                <div key={ticket.id} className="ticket-tier-card">
                  <div className="ticket-tier-head">
                    <div className="min-w-0">
                      <h3 className="font-bold text-base break-words">{ticket.name}</h3>
                      {ticket.description && <p className="muted text-sm mt-0.5 break-words">{ticket.description}</p>}
                    </div>
                    <Badge tone={ticket.active ? 'green' : 'neutral'}>{ticket.active ? 'Active' : 'Inactive'}</Badge>
                  </div>

                  <div className="progress-track">
                    <div className={`progress-fill ${ticket.active ? 'progress-fill-green' : ''}`} style={{ width: `${tierPct}%` }} />
                  </div>

                  <div className="ticket-tier-stats">
                    <span>{formatNumber(ticket.registered)} / {formatNumber(ticket.capacity)} claimed</span>
                    <span>{formatNumber(ticket.remaining)} category left</span>
                    <span>{formatNumber(ticket.available)} available within event limit</span>
                  </div>

                  {!cancelled && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button variant="secondary" size="sm" disabled={Boolean(busy)} onClick={() => { setError(null); setEditing(ticket); }}>
                        <Pencil size={13} /> Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          change(
                            'status',
                            () => api.patch(`${path}/tickets/${ticket.id}`, { active: !ticket.active }),
                            ticket.active ? 'Ticket deactivated.' : 'Ticket activated.',
                          )
                        }
                      >
                        {ticket.active ? 'Deactivate' : 'Activate'}
                      </Button>
                      {ticket.registered === 0 && (
                        <Button variant="ghost" size="sm" disabled={Boolean(busy)} onClick={() => { setError(null); setDeleting(ticket); }}>
                          <Trash2 size={13} /> Delete
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {editing && (
        <TicketEditor
          ticket={editing}
          tickets={tickets}
          busy={Boolean(busy)}
          onClose={closeDialog}
          error={error}
          onSave={(input) =>
            change(
              'ticket',
              () => (editing.id ? api.patch(`${path}/tickets/${editing.id}`, input) : api.post(`${path}/tickets`, input)),
              'Ticket saved.',
            )
          }
        />
      )}

      {deleting && (
        <Modal title="Delete ticket category?" onClose={closeDialog}>
          <p className="muted">Remove <strong>{deleting.name}</strong> from this event.</p>
          {error && <Notice error className="mt-3">{error.message}</Notice>}
          <div className="modal-actions">
            <Button variant="secondary" disabled={Boolean(busy)} onClick={closeDialog}>Keep ticket</Button>
            <Button variant="danger" loading={Boolean(busy)} onClick={() => change('delete', () => api.delete(`${path}/tickets/${deleting.id}`), 'Ticket deleted.')}>
              Delete ticket
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function LoadTickets({ eventId }) {
  const path = `/events/${eventId}`;
  const { data, loading, error, retry } = useApiResource(`${path}/tickets`);
  if (loading) return <Loading label="Loading ticket categories." />;
  if (error) {
    return (
      <div className="dashboard-error">
        <Notice error>{error}</Notice>
        <Button variant="secondary" onClick={retry}>Try again</Button>
        <Button to="/events" variant="ghost">Back to My Events</Button>
      </div>
    );
  }
  return <TicketManager initial={data} path={path} />;
}

export function TicketCategories() {
  const { eventId } = useParams();
  return <LoadTickets key={eventId} eventId={eventId} />;
}
