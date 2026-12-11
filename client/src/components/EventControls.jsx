import {
  BarChart3,
  Globe,
  LayoutTemplate,
  ListChecks,
  Pencil,
  QrCode,
  Ticket,
  UsersRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from './ui.jsx';

const labels = {
  open: 'open',
  closed: 'closed',
  upcoming: 'scheduled',
  'sold-out': 'sold out',
};

const statusTone = {
  published: 'green',
  draft: 'indigo',
  unpublished: 'amber',
  cancelled: 'red',
};

export function EventStatuses({ publishingStatus, registrationState }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone={statusTone[publishingStatus] || 'neutral'}>{publishingStatus}</Badge>
      {registrationState && (
        <Badge tone={registrationState === 'open' ? 'green' : registrationState === 'sold-out' ? 'amber' : 'neutral'}>
          Registration {labels[registrationState]}
        </Badge>
      )}
    </div>
  );
}

const eventSections = [
  { route: '', label: 'Overview', Icon: BarChart3 },
  { route: 'participants', label: 'Participants', Icon: UsersRound },
  { route: 'edit', label: 'Event details', Icon: Pencil },
  { route: 'landing-page', label: 'Landing page', Icon: LayoutTemplate },
  { route: 'registration-form', label: 'Registration form', Icon: ListChecks },
  { route: 'tickets', label: 'Tickets', Icon: Ticket },
  { route: 'publishing', label: 'Publishing', Icon: Globe },
  { route: 'attendance', label: 'Attendance & certificates', Icon: QrCode },
];

export function EventLinks({ id, current }) {
  return (
    <nav className="event-subnav" aria-label="Event settings">
      {eventSections.map(({ route, label, Icon }) => {
        const active = route === current;
        return (
          <Link
            key={route}
            to={`/events/${id}${route ? `/${route}` : ''}`}
            className="event-subnav-link"
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={15} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
