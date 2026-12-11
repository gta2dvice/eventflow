import { ArrowLeft, MapPinOff } from 'lucide-react';
import { Badge, Brand, Button } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function NotFound() {
  const { organization } = useAuth();
  return (
    <div className="not-found">
      <Brand />
      <main id="main" className="not-found-body">
        <span className="feature-icon"><MapPinOff size={22} aria-hidden="true" /></span>
        <Badge tone="indigo">404</Badge>
        <h1>Page not found</h1>
        <p>The address may have changed or the page may have been removed.</p>
        <Button to={organization ? '/dashboard' : '/'}>
          <ArrowLeft size={16} /> {organization ? 'Back to dashboard' : 'Back to home'}
        </Button>
      </main>
    </div>
  );
}
