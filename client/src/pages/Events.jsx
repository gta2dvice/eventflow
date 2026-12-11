import { useEffect, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Globe,
  LayoutTemplate,
  ListChecks,
  MapPin,
  Pencil,
  Plus,
  QrCode,
  Search,
  Ticket,
  UsersRound,
  Video,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, Field, Notice, PageHeader } from '../components/ui.jsx';
import { EventStatuses } from '../components/EventControls.jsx';
import { useApiResource } from '../hooks/useApiResource.js';
import { formatDateTime, formatNumber } from '../utils/format.js';

function EventCard({ event, participantsOnly }) {
  const Location = event.mode === 'online' ? Video : MapPin;
  const quickLinks = [
    { to: `/events/${event.id}/landing-page`, label: 'Landing', full: `Landing page for ${event.name}`, Icon: LayoutTemplate },
    { to: `/events/${event.id}/registration-form`, label: 'Form', full: `Registration form for ${event.name}`, Icon: ListChecks },
    { to: `/events/${event.id}/tickets`, label: 'Tickets', full: `Tickets for ${event.name}`, Icon: Ticket },
    { to: `/events/${event.id}/publishing`, label: 'Publish', full: `Publishing for ${event.name}`, Icon: Globe },
    { to: `/events/${event.id}/attendance`, label: 'Attendance', full: `Attendance for ${event.name}`, Icon: QrCode },
  ];

  return (
    <Card className="event-card">
      {event.bannerUrl ? (
        <img className="event-card-banner" src={event.bannerUrl} alt="" />
      ) : (
        <div className="event-card-accent" aria-hidden="true" />
      )}
      <div className="event-card-body">
        <div className="event-card-summary">
          <div className="event-card-title-group">
            {event.logoUrl && <img className="event-card-logo" src={event.logoUrl} alt="" />}
            <div className="min-w-0">
              <p className="event-card-category">{event.category}</p>
              <h2>{event.name}</h2>
            </div>
          </div>
        </div>

        <EventStatuses {...event} />

        <div className="event-card-meta-list">
          <div className="event-card-meta">
            <CalendarDays size={15} aria-hidden="true" />
            <span>{formatDateTime(event.startsAt)}</span>
          </div>
          <div className="event-card-meta">
            <Location size={15} aria-hidden="true" />
            <span>{event.mode === 'online' ? 'Online event' : event.venue || 'In person'}</span>
          </div>
        </div>

        {!participantsOnly && (
          <div className="event-card-quicklinks" aria-label={`Shortcuts for ${event.name}`}>
            {quickLinks.map(({ to, label, full, Icon }) => (
              <Link key={to} to={to} className="event-quick-pill" aria-label={full}>
                <Icon size={13} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
          </div>
        )}

        <div className="event-card-actions">
          <span className="event-card-count">
            {formatNumber(event.registrationCount ?? 0)} {event.registrationCount === 1 ? 'registration' : 'registrations'}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {!participantsOnly && (
              <>
                <Button variant="ghost" size="sm" to={`/events/${event.id}`} aria-label={`Overview for ${event.name}`}>
                  <BarChart3 size={14} /> Overview
                </Button>
                <Button variant="secondary" size="sm" to={`/events/${event.id}/edit`} aria-label={`Manage ${event.name}`}>
                  <Pencil size={14} /> Manage
                </Button>
              </>
            )}
            <Button
              variant={participantsOnly ? 'primary' : 'ghost'}
              size="sm"
              to={`/events/${event.id}/participants`}
              aria-label={`Participants for ${event.name}`}
            >
              <UsersRound size={14} /> Participants
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

const validStatuses = ['draft', 'published', 'unpublished', 'cancelled'];

export function Events({ participantsOnly = false }) {
  const [params, setParams] = useSearchParams();
  const activeQuery = params.get('q') || '';
  const activeStatus = params.get('status') || '';
  const page = Number(params.get('page')) || 1;
  const [query, setQuery] = useState(activeQuery);
  useEffect(() => { setQuery(activeQuery); }, [activeQuery]);

  const apiParams = new URLSearchParams({ page: String(page) });
  if (activeQuery) apiParams.set('q', activeQuery);
  if (validStatuses.includes(activeStatus)) apiParams.set('status', activeStatus);
  const { data, loading, error, retry } = useApiResource('/events?' + apiParams);

  function updateFilters(search, status, nextPage = 1) {
    const next = new URLSearchParams();
    if (search.trim()) next.set('q', search.trim());
    if (status) next.set('status', status);
    if (nextPage > 1) next.set('page', String(nextPage));
    setParams(next);
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title={participantsOnly ? 'Participants' : 'My Events'}
        subtitle={
          participantsOnly
            ? 'Select an event to search participants, review answers, and export records.'
            : 'Create, configure, publish, and track attendance across your organization’s events.'
        }
        actions={!participantsOnly && <Button to="/events/new"><Plus size={17} /> Create event</Button>}
      />

      <Card className="event-filters">
        <form onSubmit={(event) => { event.preventDefault(); updateFilters(query, activeStatus); }}>
          <Field
            label="Search events"
            type="search"
            value={query}
            maxLength={100}
            placeholder="Event name or category"
            onChange={(event) => setQuery(event.target.value)}
          />
          <Field
            label="Status"
            as="select"
            value={activeStatus}
            onChange={(event) => updateFilters(query, event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="unpublished">Unpublished</option>
            <option value="cancelled">Cancelled</option>
          </Field>
          <Button type="submit" variant="secondary">
            <Search size={16} /> Search
          </Button>
          {(activeQuery || activeStatus) && (
            <Button variant="ghost" onClick={() => { setQuery(''); updateFilters('', ''); }}>
              Clear filters
            </Button>
          )}
        </form>
      </Card>

      {loading && (
        <div className="event-grid" role="status" aria-label="Loading events">
          {[0, 1, 2].map((key) => <Card key={key} className="skeleton panel-skeleton" aria-hidden="true" />)}
        </div>
      )}

      {error && (
        <div className="dashboard-error">
          <Notice error>{error}</Notice>
          <Button variant="secondary" onClick={retry}>Try again</Button>
        </div>
      )}

      {data?.events.length > 0 && (
        <div className="event-grid">
          {data.events.map((event) => (
            <EventCard key={event.id} event={event} participantsOnly={participantsOnly} />
          ))}
        </div>
      )}

      {data && !data.events.length && (
        <Card>
          <EmptyState
            title={activeQuery || activeStatus ? 'No matching events' : 'No events here yet'}
            action={
              !participantsOnly && !activeQuery && !activeStatus
                ? <Button to="/events/new" size="sm"><Plus size={15} /> Create event</Button>
                : undefined
            }
          >
            {activeQuery || activeStatus
              ? 'Try another search query or status filter.'
              : 'Create a draft to start planning your first event.'}
          </EmptyState>
        </Card>
      )}

      {data && (pages > 1 || page > 1) && (
        <nav className="event-pagination" aria-label="Event pages">
          <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => updateFilters(activeQuery, activeStatus, page - 1)}>
            <ChevronLeft size={16} /> Previous
          </Button>
          <small className="muted ef-tabular">Page {page} of {pages}</small>
          <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => updateFilters(activeQuery, activeStatus, page + 1)}>
            Next <ChevronRight size={16} />
          </Button>
        </nav>
      )}
    </>
  );
}
