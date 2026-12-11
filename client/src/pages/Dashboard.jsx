import { DemoActions } from '../components/DemoActions.jsx';
import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  History,
  Plus,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, Notice, PageHeader, StatCard } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDate, formatNumber } from '../utils/format.js';

const metrics = [
  { key: 'events', label: 'Total events', note: 'All events created', Icon: CalendarDays, tone: 'indigo' },
  { key: 'activeEvents', label: 'Active events', note: 'Published and current', Icon: CalendarCheck, tone: 'green' },
  { key: 'registrations', label: 'Total registrations', note: 'Across all events', Icon: UsersRound, tone: 'blue' },
];

function Skeleton() {
  return (
    <div role="status" aria-label="Loading dashboard">
      <div className="metric-grid">
        {metrics.map(({ key }) => <Card key={key} className="skeleton metric-skeleton" aria-hidden="true" />)}
      </div>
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
      <div className="panel-heading">
        <div className="panel-heading-title">
          <span className="panel-icon"><Icon size={17} aria-hidden="true" /></span>
          <div>
            <h2>{title}</h2>
            <p>{detail}</p>
          </div>
        </div>
        <Button to="/events" variant="ghost" size="sm">View all</Button>
      </div>
      {events.length ? (
        <ul className="record-list">
          {events.map((event) => {
            const eventId = event._id || event.id;
            return (
              <li key={eventId}>
                <div className="record-text">
                  <Link to={`/events/${eventId}`} className="record-link">{event.name}</Link>
                  <small>
                    {formatDate(past ? event.endsAt : event.startsAt)} · {event.mode === 'online' ? 'Online' : event.venue || 'In person'}
                    {typeof event.registrationCount === 'number' ? ` · ${formatNumber(event.registrationCount)} registered` : ''}
                  </small>
                </div>
                <Badge tone={event.publishingStatus === 'published' ? 'green' : event.publishingStatus === 'draft' ? 'indigo' : 'neutral'}>
                  {event.publishingStatus}
                </Badge>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={Icon} title={emptyTitle}>{emptyCopy}</EmptyState>
      )}
    </Card>
  );
}

function RecentRegistrations({ entries }) {
  return (
    <Card className="dashboard-panel mt-5">
      <div className="panel-heading">
        <div className="panel-heading-title">
          <span className="panel-icon"><UsersRound size={17} aria-hidden="true" /></span>
          <div>
            <h2>Recent registrations</h2>
            <p>Latest confirmed participants across your organization’s events</p>
          </div>
        </div>
      </div>
      {entries.length ? (
        <ul className="record-list">
          {entries.map((entry) => (
            <li key={entry._id}>
              <div className="record-text">
                <strong>{entry.participantName || entry.participantEmail || entry.registrationId}</strong>
                <small>
                  {entry.eventName} · <span className="ef-mono">{entry.registrationId}</span>
                </small>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <span className="record-date">{formatDate(entry.registeredAt)}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  to={`/events/${entry.eventId}/participants?q=${encodeURIComponent(entry.registrationId)}`}
                  aria-label={`Find registration ${entry.registrationId}`}
                >
                  View
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={UsersRound} title="No registrations yet">
          New registrations will appear here as participants sign up for your published events.
        </EmptyState>
      )}
    </Card>
  );
}

export function Dashboard() {
  const { organization } = useAuth();
  const { data, loading, error, retry } = useApiResource('/dashboard');

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={`Workspace overview for ${organization.name}.`}
        actions={<Button to="/events/new"><Plus size={17} /> Create event</Button>}
      />

      <DemoActions page="dashboard" refresh={retry} />
        {loading && <Skeleton />}
      {error && (
        <div className="dashboard-error">
          <Notice error>{error}</Notice>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      )}

      {data && (
        <>
          <div className="metric-grid">
            {metrics.map(({ key, Icon, tone, label, note }) => (
              <StatCard
                key={key}
                label={label}
                value={formatNumber(data.totals[key])}
                note={note}
                icon={Icon}
                tone={tone}
              />
            ))}
          </div>

          {!data.totals.events && (
            <div className="getting-started">
              <span className="getting-started-icon"><CalendarDays size={20} aria-hidden="true" /></span>
              <div>
                <strong>Start with your first event</strong>
                <p>Create an event draft, customize its landing page and registration form, then publish a shareable link.</p>
              </div>
              <Button to="/events/new" variant="primary" size="sm">
                Create your first event <ArrowRight size={15} />
              </Button>
            </div>
          )}

          <div className="dashboard-grid">
            <EventsPanel
              title="Upcoming events"
              detail="Scheduled on your calendar"
              events={data.upcomingEvents}
              Icon={CalendarClock}
              emptyTitle="No upcoming events"
              emptyCopy="Scheduled events will appear here as their start dates approach."
            />
            <EventsPanel
              title="Past events"
              detail="Completed or concluded"
              events={data.pastEvents}
              Icon={History}
              past
              emptyTitle="No past events"
              emptyCopy="Completed events will appear here after their end dates."
            />
          </div>

          <RecentRegistrations entries={data.recentRegistrations} />
        </>
      )}
    </>
  );
}
