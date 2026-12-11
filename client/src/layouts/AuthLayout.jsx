import { ArrowLeft, Award, QrCode, ShieldCheck, Ticket } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import { Brand } from '../components/ui.jsx';

export function AuthLayout() {
  return (
    <div className="auth-layout">
      <section className="auth-main">
        <div className="auth-nav">
          <Brand />
          <Link to="/" className="text-action inline-flex items-center gap-2 text-sm">
            <ArrowLeft size={15} /> Back to home
          </Link>
        </div>
        <main id="main" className="auth-content">
          <Outlet />
        </main>
      </section>
      <aside className="auth-aside" aria-label="Platform highlights">
        <div className="auth-aside-content">
          <span className="hero-icon"><Ticket size={24} /></span>
          <h2>Event operations, engineered for reliability.</h2>
          <p>Launch event pages, collect structured registrations, admit attendees with private QR passes, and issue verifiable certificates from one tenant-isolated workspace.</p>
          <div className="auth-aside-points">
            <div className="auth-aside-point"><QrCode size={18} aria-hidden="true" /> Smart QR check-in &amp; live attendance register</div>
            <div className="auth-aside-point"><Award size={18} aria-hidden="true" /> Signed PDF certificates with public verification</div>
            <div className="auth-aside-point"><ShieldCheck size={18} aria-hidden="true" /> Multi-tenant isolation &amp; transactional seat locks</div>
          </div>
        </div>
      </aside>
    </div>
  );
}
