import { ArrowLeft, CalendarDays, ChartNoAxesCombined, ShieldCheck } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../components/ui.jsx';

export function AuthLayout() {
  return (
    <div className="auth-layout">
      <section className="auth-main">
        <div className="auth-nav"><Brand /><Link to="/" className="text-action inline-flex items-center gap-2"><ArrowLeft size={16} /> Home</Link></div>
        <main id="main" className="auth-content"><Outlet /></main>
      </section>
      <aside className="auth-aside">
        <div className="auth-aside-content">
          <span className="hero-icon"><CalendarDays size={28} /></span>
          <h2>Your events, in one workspace.</h2>
          <p>Give your organization a dedicated place to keep track of events and registrations.</p>
          <div className="auth-aside-point"><ChartNoAxesCombined size={21} /> See what’s coming up at a glance</div>
          <div className="auth-aside-point"><ShieldCheck size={21} /> Access your organization’s private dashboard</div>
        </div>
      </aside>
    </div>
  );
}
