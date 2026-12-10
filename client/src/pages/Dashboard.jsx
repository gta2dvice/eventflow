import { ArrowRight, CalendarCheck, CalendarClock, CalendarDays, History, Plus, UsersRound } from 'lucide-react';
import { Badge, Button, Card, EmptyState, Notice } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDate, formatNumber } from '../utils/format.js';

const metrics = [
  { key: 'events', label: 'Total events', note: 'All events created', Icon: CalendarDays, tone: 'indigo' },
  { key: 'activeEvents', label: 'Active events', note: 'Published and still current', Icon: CalendarCheck, tone: 'green' },
  { key: 'registrations', label: 'Total registrations', note: 'Across all your events', Icon: UsersRound, tone: 'blue' },
];

function Skeleton() {
  return (
    <div role="status" aria-label="Loading dashboard">
      <div className="metric-grid">{metrics.map(({ key }) => <Card key={key} className="skeleton metric-skeleton" aria-hidden="true" />)}</div>
      <div className="dashboard-grid">
        <Card className="skeleton panel-skeleton" aria-hidden="true" />
        <Card className="skeleton panel-skeleton" aria-hidden="true" />
      </div>
      <Card className="skeleton panel-skeleton mt-5" aria-hidden="true" />
    </div>
  );
}

function EventsPanel({ title, detail, events, Icon, emptyTitle, emptyCopy, past }) {
  return (
    <Card className="dashboard-panel">
      <div className="panel-heading"><span className="panel-icon"><Icon size={19} /></span><div><h2>{title}</h2><p>{detail}</p></div></div>
      {events.length ? (
        <ul className="record-list">
          {events.map((event) => (
            <li key={event._id}>
              <div className="record-text"><strong>{event.name}</strong>
                <small>{formatDate(past ? event.endsAt : event.startsAt)} · {event.mode === 'online' ? 'Online' : event.venue || 'In person'}</small>
              </div>
              <Badge tone={event.publishingStatus === 'published' ? 'green' : 'neutral'}>{event.publishingStatus}</Badge>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={Icon} title={emptyTitle}>{emptyCopy}</EmptyState>}
    </Card>
  );
}

function RecentRegistrations({ entries }) {
  return (
    <Card className="dashboard-panel mt-5">
      <div className="panel-heading"><span className="panel-icon"><UsersRound size={19} /></span><div><h2>Recent registrations</h2><p>The latest sign-ups across your events</p></div></div>
      {entries.length ? (
        <ul className="record-list">
          {entries.map((entry) => (
            <li key={entry._id}>
              <div className="record-text">
                <strong>{entry.participantName || entry.participantEmail || entry.registrationId}</strong><small>{entry.eventName} · {entry.registrationId}</small>
              </div>
              <div className="flex flex-wrap items-center gap-2"><span className="record-date">{formatDate(entry.registeredAt)}</span>
                <Button variant="ghost" to={`/events/${entry.eventId}/participants?q=${encodeURIComponent(entry.registrationId)}`} aria-label={`Find registration ${entry.registrationId}`}>View</Button>
              </div>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={UsersRound} title="No registrations yet">New registrations will appear here as participants sign up for your events.</EmptyState>}
    </Card>
  );
}

export function Dashboard() {
  const { organization } = useAuth();
  const { data, loading, error, retry } = useApiResource('/dashboard');
  return (
    <>
      <div className="page-heading dashboard-heading">
        <div><h1>Dashboard</h1><p>Here’s what’s happening at {organization.name}.</p></div>
        <Button to="/events/new"><Plus size={18} /> Create event</Button>
      </div>
      {loading && <Skeleton />}
      {error && <div className="dashboard-error"><Notice error>{error}</Notice><Button variant="secondary" onClick={retry}>Try again</Button></div>}
      {data && (
        <>
          <div className="metric-grid">
            {metrics.map(({ key, Icon, tone, label, note }) => (
              <Card key={key} className="metric">
                <div className="metric-head"><span className={`metric-icon tone-${tone}`}><Icon size={20} /></span><h2>{label}</h2></div>
                <strong>{formatNumber(data.totals[key])}</strong><p>{note}</p>
              </Card>
            ))}
          </div>
          {!data.totals.events && (
            <div className="getting-started">
              <span className="getting-started-icon"><CalendarDays size={22} /></span>
              <div><strong>Start with your first event</strong><p>Your dashboard will show event activity as your workspace grows.</p></div>
              <Button to="/events/new" variant="ghost">Create your first event <ArrowRight size={16} /></Button>
            </div>
          )}
          <div className="dashboard-grid">
            <EventsPanel title="Upcoming events" detail="Events on your calendar" events={data.upcomingEvents} Icon={CalendarClock}
              emptyTitle="No upcoming events" emptyCopy="Scheduled events will appear here as their start dates approach." />
            <EventsPanel title="Past events" detail="Events that have ended" events={data.pastEvents} Icon={History} past
              emptyTitle="No past events" emptyCopy="Completed events will appear here after their end dates." />
          </div>
          <RecentRegistrations entries={data.recentRegistrations} />
        </>
      )}
    </>
  );
}
