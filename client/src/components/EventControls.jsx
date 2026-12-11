import { Badge, Button } from './ui.jsx';

const labels = { open: 'open', closed: 'closed', upcoming: 'scheduled', 'sold-out': 'sold out' };

export function EventStatuses({ publishingStatus, registrationState }) {
  return <div className="flex flex-wrap gap-1">
    <Badge tone={publishingStatus === 'published' ? 'green' : publishingStatus === 'draft' ? 'indigo' : 'neutral'}>{publishingStatus}</Badge>
    {registrationState && <Badge tone={registrationState === 'open' ? 'green' : 'neutral'}>Registration {labels[registrationState]}</Badge>}
  </div>;
}

export function EventLinks({ id, current }) {
  const links = [['', 'Overview'], ['participants', 'Participants'], ['edit', 'Event details'], ['landing-page', 'Landing page'],
    ['registration-form', 'Registration form'], ['tickets', 'Tickets'], ['publishing', 'Publishing'], ['attendance', 'Attendance & certificates']];
  return <nav className="mb-4 flex flex-wrap gap-1" aria-label="Event settings">
    {links.map(([route, label]) => <Button key={route} to={`/events/${id}${route ? `/${route}` : ''}`} aria-current={route === current ? 'page' : undefined}
      variant={route === current ? 'secondary' : 'ghost'}>{label}</Button>)}
  </nav>;
}
