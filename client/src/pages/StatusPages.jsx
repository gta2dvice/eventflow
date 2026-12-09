import { ArrowLeft, MapPinOff, UsersRound } from 'lucide-react';
import { Badge, Brand, Button, Card, EmptyState } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const modules = {
  participants: { title: 'Participants', Icon: UsersRound, detail: 'Participant search, filters and CSV export are scheduled for a future phase.' },
};

export function PendingModule({ page }) {
  const { title, Icon, detail } = modules[page];
  return (
    <>
      <div className="page-heading"><div><h1>{title}</h1><p>{detail}</p></div><Badge tone="indigo">Pending implementation</Badge></div>
      <Card className="pending-card">
        <EmptyState icon={Icon} title={title} />
        <Button to="/dashboard" variant="secondary"><ArrowLeft size={16} /> Back to dashboard</Button>
      </Card>
    </>
  );
}

export function NotFound() {
  const { organization } = useAuth();
  return (
    <div className="not-found">
      <Brand />
      <main id="main" className="not-found-body">
        <span className="feature-icon"><MapPinOff size={24} /></span>
        <Badge>404</Badge>
        <h1>Page not found</h1>
        <p>The address may have changed or the page may have been removed.</p>
        <Button to={organization ? '/dashboard' : '/'}><ArrowLeft size={17} /> {organization ? 'Back to dashboard' : 'Back to home'}</Button>
      </main>
    </div>
  );
}
