import { ArrowRight, CalendarDays, ChartNoAxesCombined, LayoutDashboard, ShieldCheck, Users } from 'lucide-react';
import { Brand, Button } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const features = [
  { Icon: LayoutDashboard, title: 'A clear overview', detail: 'See event activity, upcoming dates and recent registrations from your dashboard.' },
  { Icon: Users, title: 'Built for organizations', detail: 'Keep your contact details and branding together in a dedicated workspace.' },
  { Icon: ShieldCheck, title: 'Private by default', detail: 'Your workspace data stays scoped to your organization.' },
];

export function Home() {
  const { organization, loading } = useAuth();
  const workspaceLink = organization ? '/dashboard' : '/signup';
  return (
    <div className="home">
      <header className="home-nav">
        <Brand />
        <div className="home-nav-actions">
          {organization ? <Button to="/dashboard" variant="secondary">Workspace <ArrowRight size={16} /></Button> : <>
            <Button to="/login" variant="ghost">Sign in</Button>
            <Button to="/signup" variant="secondary">Get started <ArrowRight size={16} /></Button>
          </>}
        </div>
      </header>
      <main id="main">
        <section className="home-hero">
          <div className="hero-copy">
            <h1>Make every event<br className="hero-break" /> <span>come together.</span></h1>
            <p>Give your organization one place to see what’s coming up, track registrations, and manage your event workspace.</p>
            <Button to={workspaceLink} className="hero-action">{organization ? 'Open your workspace' : 'Create your workspace'} <ArrowRight size={18} /></Button>
            {!loading && !organization && <p className="hero-caption">Already have a workspace? <Button to="/login" variant="inline">Sign in</Button></p>}
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="hero-orbit orbit-one" />
            <div className="hero-orbit orbit-two" />
            <div className="hero-dot dot-one" /><div className="hero-dot dot-two" /><div className="hero-dot dot-three" />
            <div className="calendar-art">
              <div className="calendar-art-top"><CalendarDays size={22} /><span>Event calendar</span></div>
              <div className="calendar-art-grid">
                {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => <span key={index} className="art-weekday">{day}</span>)}
                {Array.from({ length: 21 }, (_, index) => <span key={index} className={index === 10 || index === 15 ? 'art-selected' : 'art-day'} />)}
              </div>
            </div>
            <div className="hero-chip hero-chip-activity"><span><ChartNoAxesCombined size={20} /></span> Event activity</div>
            <div className="hero-chip hero-chip-people"><span><Users size={20} /></span> Registrations</div>
          </div>
        </section>
        <section className="feature-grid" aria-label="Workspace features">
          {features.map(({ Icon, title, detail }) => (
            <article key={title} className="feature-card">
              <span className="feature-icon"><Icon size={21} /></span>
              <h2>{title}</h2><p>{detail}</p>
            </article>
          ))}
        </section>
      </main>
      <footer className="home-footer"><Brand /><span>Event management for organizing teams</span></footer>
    </div>
  );
}
