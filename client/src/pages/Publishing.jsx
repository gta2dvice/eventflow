import { useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, Circle, Copy, ExternalLink, Globe } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { EventLinks, EventStatuses } from '../components/EventControls.jsx';
import { Button, Card, Loading, Notice } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { api, getError } from '../services/api.js';

const checks = [
  ['details', 'Valid event details', 'edit'],
  ['landing', 'Saved landing page', 'landing-page'],
  ['form', 'Saved registration form with at least one question', 'registration-form'],
  ['tickets', 'At least one active ticket category', 'tickets'],
  ['settings', 'Event capacity and registration window', 'tickets'],
];

function PublishingControls({ initial, endpoint }) {
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const link = useRef(null);
  const toast = useToast();
  const { event } = data;
  const published = event.publishingStatus === 'published';
  const cancelled = event.publishingStatus === 'cancelled';
  const manualOpen = data.registrationStatus === 'open';
  const publicPath = `/event/${event.slug}`;
  const publicUrl = new URL(publicPath, window.location.origin).href;

  async function update(action, message) {
    setBusy(true);
    setError('');
    try {
      setData(await api.patch(endpoint, { action }));
      toast(message);
    } catch (failure) {
      setError(getError(failure).message);
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl() {
    setError('');
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast('Public URL copied.');
    } catch {
      link.current.focus();
      link.current.select();
      setError('The URL is selected. Press Ctrl+C or Command+C to copy it.');
    }
  }

  return <>
    <Button to="/events" variant="ghost" className="mb-3"><ArrowLeft size={16} /> My Events</Button>
    <div className="page-heading"><div><h1>Publishing</h1><p>{event.name}</p></div><EventStatuses publishingStatus={event.publishingStatus} registrationState={data.registrationState} /></div>
    <EventLinks id={event.id} current="publishing" />
    {error && <Notice error>{error}</Notice>}
    {cancelled && <Notice>This cancelled event's publishing settings are read-only.</Notice>}
    <div className="dashboard-grid mt-4">
      <Card className="settings-card form-stack">
        <div className="section-heading"><h2>Publishing checklist</h2></div>
        <ul className="record-list" aria-label="Publishing readiness">
          {checks.map(([key, label, route]) => {
            const done = data.checklist[key];
            const Icon = done ? CheckCircle2 : Circle;
            return <li key={key}>
              <div className="flex items-center gap-2"><Icon size={18} className={done ? 'text-emerald-600 shrink-0' : 'muted shrink-0'} aria-label={done ? 'Ready' : 'Incomplete'} role="img" /><span>{label}</span></div>
              <Button variant="ghost" to={`/events/${event.id}/${route}`} aria-label={`${done ? 'Review' : 'Complete'} ${label.toLowerCase()}`}>{done ? 'Review' : 'Complete'}</Button>
            </li>;
          })}
        </ul>
      </Card>
      <Card className="settings-card form-stack">
        <div className="section-heading"><h2>Public event page</h2></div>
        <label className="field"><span className="text-sm font-semibold">Public event URL</span><input ref={link} readOnly value={publicUrl} className="input mt-1" /></label>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copyUrl}><Copy size={16} /> Copy URL</Button>
          {published && <Button variant="secondary" to={publicPath} target="_blank" rel="noopener"><ExternalLink size={16} /> Open public page</Button>}
        </div>
        {!cancelled && <>
          <p className="field-hint">{published ? 'Closing registration keeps the public event page online.' : 'Publishing makes this URL accessible to anyone.'}</p>
          <div className="flex flex-wrap gap-2">
            {published ? <Button variant="secondary" disabled={busy} onClick={() => update('unpublish', 'Event unpublished.')}>Unpublish event</Button>
              : <Button disabled={!data.ready || busy} onClick={() => update('publish', 'Event published.')}><Globe size={17} /> Publish event</Button>}
            {published && <Button variant={manualOpen ? 'secondary' : 'primary'} disabled={busy || (!manualOpen && !data.canOpenRegistration)}
              onClick={() => update(manualOpen ? 'close-registration' : 'open-registration', manualOpen ? 'Registration closed.' : 'Registration enabled.')}>
              {manualOpen ? 'Close registrations' : 'Open registrations'}
            </Button>}
          </div>
          {published && !manualOpen && !data.canOpenRegistration && <p className="field-hint">Opening requires a complete checklist, an unexpired window and available seats.</p>}
        </>}
      </Card>
    </div>
  </>;
}

function LoadPublishing({ eventId }) {
  const endpoint = `/events/${eventId}/publishing`;
  const { data, error, loading, retry } = useApiResource(endpoint);
  if (loading) return <Loading label="Loading publishing settings." />;
  if (error) return <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button><Button to="/events" variant="ghost">Back to My Events</Button></div>;
  return <PublishingControls initial={data} endpoint={endpoint} />;
}

export function Publishing() {
  const { eventId } = useParams();
  return <LoadPublishing key={eventId} eventId={eventId} />;
}
