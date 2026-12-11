import { DemoFill, demoEvent } from '../components/DemoFill.jsx';
import { useState } from 'react';
import { ArrowLeft, CircleX, Save } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, Card, Field, Loading, Modal, Notice, PageHeader } from '../components/ui.jsx';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { LogoField } from '../components/LogoField.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';
import { eventDateParts, eventInstant } from '../utils/eventDateTime.js';

const mediaFields = [
  { key: 'banner', removeKey: 'removeBanner', label: 'Event banner' },
  { key: 'logo', removeKey: 'removeLogo', label: 'Event logo' },
];
const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function initialValues(event, organization) {
  const start = eventDateParts(event?.startsAt, '09:00');
  const end = eventDateParts(event?.endsAt, '10:00');
  return {
    name: event?.name ?? '',
    description: event?.description ?? '',
    category: event?.category ?? '',
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    mode: event?.mode ?? 'offline',
    venue: event?.venue ?? '',
    organizerName: event?.organizer?.name ?? organization.name,
    organizerDetails: event?.organizer?.details ?? '',
    contactEmail: event?.contact?.email ?? organization.email,
    contactPhone: event?.contact?.phone ?? organization.phone ?? '',
  };
}

function EventForm({ event }) {
  const { organization } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const capability = useApiResource('/capabilities');
  const [values, setValues] = useState(() => initialValues(event, organization));
  const [files, setFiles] = useState({});
  const [removed, setRemoved] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const cancelled = event?.publishingStatus === 'cancelled';

  function change({ target }) {
    setValues((previous) => {
      const next = { ...previous, [target.name]: target.value };
      if (target.name === 'mode') next.venue = '';
      if (target.name === 'startDate' && (!previous.endDate || previous.endDate === previous.startDate)) next.endDate = target.value;
      return next;
    });
    setErrors((previous) => ({
      ...previous,
      [target.name]: undefined,
      ...(target.name.startsWith('start') && { startsAt: undefined, endsAt: undefined }),
      ...(target.name.startsWith('end') && { endsAt: undefined }),
    }));
  }

  function input(name) {
    return { name, value: values[name], error: errors[name], onChange: change };
  }

  async function submit(formEvent) {
    formEvent.preventDefault();
    setMessage('');
    setErrors({});
    const { startDate, startTime, endDate, endTime, ...details } = values;
    const startsAt = eventInstant(startDate, startTime, event?.startsAt);
    const endsAt = eventInstant(endDate, endTime, event?.endsAt);
    if (!startsAt || !endsAt) {
      setErrors({
        startsAt: !startsAt ? 'Enter a valid start date and time.' : undefined,
        endsAt: !endsAt ? 'Enter a valid end date and time.' : undefined,
      });
      return;
    }
    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      setErrors({ endsAt: 'Enter a valid end time after the start time.' });
      return;
    }

    const payload = new FormData();
    const datesChanged = !event || startsAt !== event.startsAt || endsAt !== event.endsAt;
    const timeZone = datesChanged ? browserTimeZone : event.timeZone ?? browserTimeZone;
    const fields = { ...details, startsAt, endsAt, timeZone };
    for (const [key, value] of Object.entries(fields)) payload.set(key, value);
    for (const { key, removeKey } of mediaFields) {
      if (files[key]) payload.set(key, files[key]);
      if (removed[key]) payload.set(removeKey, 'true');
    }

    setBusy(true);
    try {
      if (event) await api.patch(`/events/${event.id}`, payload);
      else await api.post('/events', payload);
      toast(event ? 'Event updated.' : 'Event draft created.');
      navigate('/events');
    } catch (error) {
      const failure = getError(error);
      setMessage(failure.message);
      setErrors(failure.fields);
    } finally {
      setBusy(false);
    }
  }

  async function cancelEvent() {
    setBusy(true);
    setCancelError('');
    try {
      await api.post(`/events/${event.id}/cancel`);
      toast('Event cancelled.');
      navigate('/events');
    } catch (error) {
      setCancelError(getError(error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        backTo="/events"
        backLabel={<><ArrowLeft size={15} /> My Events</>}
        title={event ? 'Manage event' : 'Create event'}
        subtitle={event ? event.name : 'Configure core event details, schedule, and location to start your draft.'}
        badges={event && <EventStatuses {...event} />}
      />

      {event && <EventLinks id={event.id} current="edit" />}
      {cancelled && <Notice tone="warning" className="mb-4">This event has been cancelled. Its details are read-only.</Notice>}
      {message && <Notice error className="mb-4">{message}</Notice>}

      <form onSubmit={submit}>
        <fieldset className="event-form" disabled={cancelled || busy}>
        <DemoFill enabled={capability.data?.demoMode} hasValues={Boolean(event) || JSON.stringify(values) !== JSON.stringify(initialValues(event, organization))} onFill={() => { setValues(v => ({ ...v, ...demoEvent() })); setErrors({}); }} />
          <div className="settings-grid">
            <div className="form-stack">
              <Card className="settings-card">
                <div className="section-heading">
                  <div>
                    <h2>Event details</h2>
                    <p>Core identity, schedule, and venue information.</p>
                  </div>
                </div>
                <div className="form-stack">
                  <div className="form-grid">
                    <Field label="Event name" required minLength={2} maxLength={160} {...input('name')} />
                    <Field label="Category" required maxLength={100} placeholder="e.g. Workshop" {...input('category')} />
                  </div>
                  <Field label="Description" multiline rows={4} required maxLength={5000} {...input('description')} />
                  <p className="field-hint">Times are shown in your current time zone ({browserTimeZone}).</p>
                  <div className="form-grid">
                    <Field label="Start date" type="date" required {...input('startDate')} />
                    <Field label="Start time" type="time" required {...input('startTime')} error={errors.startsAt} />
                    <Field label="End date" type="date" required min={values.startDate || undefined} {...input('endDate')} />
                    <Field label="End time" type="time" required {...input('endTime')} error={errors.endsAt} />
                    <Field label="Event format" as="select" {...input('mode')}>
                      <option value="offline">In person</option>
                      <option value="online">Online</option>
                    </Field>
                    <Field
                      label={values.mode === 'offline' ? 'Venue' : 'Meeting link'}
                      type={values.mode === 'offline' ? 'text' : 'url'}
                      required={values.mode === 'offline'}
                      maxLength={500}
                      {...input('venue')}
                    />
                  </div>
                </div>
              </Card>

              <Card className="settings-card">
                <div className="section-heading">
                  <div>
                    <h2>Organizer and contact</h2>
                    <p>Displayed to attendees on public pages and tickets.</p>
                  </div>
                </div>
                <div className="form-stack">
                  <Field label="Organizer name" required maxLength={120} {...input('organizerName')} />
                  <Field label="Organizer details" multiline rows={2} maxLength={1000} {...input('organizerDetails')} />
                  <div className="form-grid">
                    <Field label="Contact email" type="email" required maxLength={254} {...input('contactEmail')} />
                    <Field label="Contact phone" type="tel" maxLength={25} {...input('contactPhone')} />
                  </div>
                </div>
              </Card>
            </div>

            <div className="form-stack">
              <Card className="settings-card">
                <div className="section-heading">
                  <div>
                    <h2>Event images</h2>
                    <p>Optional banner and emblem shown on event cards and landing pages.</p>
                  </div>
                </div>
                <div className="form-stack">
                  {mediaFields.map(({ key, label }) => (
                    <div key={key}>
                      <LogoField
                        label={label}
                        logo={files[key]}
                        currentUrl={removed[key] ? null : event?.[key + 'Url']}
                        onChange={(file) => {
                          setFiles((previous) => ({ ...previous, [key]: file }));
                          setRemoved((previous) => ({ ...previous, [key]: false }));
                        }}
                        disabled={capability.loading}
                        unavailable={capability.data?.logoUpload === false}
                        error={errors[key]}
                      />
                      {event?.[key + 'Url'] && !files[key] && !cancelled && (
                        <button
                          type="button"
                          className="text-action mt-2 text-sm"
                          onClick={() => setRemoved((previous) => ({ ...previous, [key]: !previous[key] }))}
                        >
                          {removed[key] ? 'Keep' : 'Remove'} current {key}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </fieldset>

        {!cancelled && (
          <div className="event-form-actions">
            {event && (
              <Button variant="secondary" disabled={busy} onClick={() => { setCancelError(''); setConfirming(true); }}>
                <CircleX size={16} /> Cancel event
              </Button>
            )}
            <Button type="submit" loading={busy}>
              <Save size={16} /> {event ? 'Save changes' : 'Save draft'}
            </Button>
          </div>
        )}
      </form>

      {confirming && (
        <Modal title="Cancel this event?" onClose={() => { if (!busy) setConfirming(false); }}>
          <p className="muted">Cancellation closes registrations immediately, revokes public access, and makes this event read-only while preserving participant records.</p>
          {cancelError && <Notice error className="mt-3">{cancelError}</Notice>}
          <div className="modal-actions">
            <Button variant="secondary" disabled={busy} onClick={() => setConfirming(false)}>Keep event</Button>
            <Button variant="danger" loading={busy} onClick={cancelEvent}>Confirm cancellation</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function ExistingEvent({ eventId }) {
  const { data, loading, error, retry } = useApiResource(`/events/${eventId}`);
  if (loading) return <Loading label="Loading event." />;
  if (error) {
    return (
      <div className="dashboard-error">
        <Notice error>{error}</Notice>
        <Button variant="secondary" onClick={retry}>Try again</Button>
        <Button to="/events" variant="ghost">Back to My Events</Button>
      </div>
    );
  }
  return <EventForm event={data} />;
}

export function EventFormPage() {
  const { eventId } = useParams();
  return eventId ? <ExistingEvent key={eventId} eventId={eventId} /> : <EventForm />;
}
