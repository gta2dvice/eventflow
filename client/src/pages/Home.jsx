import {
  ArrowRight,
  Award,
  CheckCircle2,
  LayoutTemplate,
  QrCode,
  Ticket,
} from 'lucide-react';
import { Badge, Brand, Button } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const features = [
  {
    Icon: LayoutTemplate,
    title: 'Three-panel page studio',
    detail: 'Build branded landing pages with structured sections, typography pairings, and live desktop or mobile previews.',
  },
  {
    Icon: Ticket,
    title: 'Transactional registration',
    detail: 'Customize 9 registration field types and enforce real-time ticket category and event-wide seat limits.',
  },
  {
    Icon: QrCode,
    title: 'Smart QR admission',
    detail: 'Issue private QR passes and PDF tickets, then scan at the door with duplicate protection and live metrics.',
  },
  {
    Icon: Award,
    title: 'Verifiable certificates',
    detail: 'Generate PDF attendance certificates with tamper-resistant public verification and instant revocation control.',
  },
];

export function Home() {
  const { organization } = useAuth();
  const workspaceLink = organization ? '/dashboard' : '/signup';

  return (
    <div className="home">
      <header className="home-header">
        <div className="home-nav">
          <Brand />
          <div className="home-nav-actions">
            {organization ? (
              <Button to="/dashboard" variant="secondary">
                Open workspace <ArrowRight size={16} />
              </Button>
            ) : (
              <>
                <Button to="/login" variant="ghost">Sign in</Button>
                <Button to="/signup" variant="primary">Get started <ArrowRight size={16} /></Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="home-main">
        <section className="home-hero">
          <div className="hero-copy">
            <h1>
              Run every event from <span>page to certificate.</span>
            </h1>
            <p>
              EventFlow gives organizing teams one structured studio to publish event pages, capture custom registrations, admit guests with QR passes, and issue publicly verifiable certificates.
            </p>
            <div className="hero-actions">
              <Button to={workspaceLink} size="lg">
                {organization ? 'Open your workspace' : 'Create your workspace'} <ArrowRight size={17} />
              </Button>
            </div>
          </div>

          <div className="home-studio-preview" aria-hidden="true">
            <div className="studio-window">
              <div className="studio-topbar">
                <div className="studio-dots"><span /><span /><span /></div>
                <span>EventFlow Studio · TechNova Summit</span>
                <Badge tone="green">Published</Badge>
              </div>
              <div className="studio-body">
                <div className="studio-event-row">
                  <div>
                    <strong>TechNova Summit 2026</strong>
                    <small>Dec 20–21 · Convention Center Hall B · UTC</small>
                  </div>
                  <Badge tone="indigo">Registration Open</Badge>
                </div>
                <div className="studio-kpi-row">
                  <div className="studio-kpi">
                    <span>Registered</span>
                    <strong>142 / 200</strong>
                  </div>
                  <div className="studio-kpi">
                    <span>Checked in</span>
                    <strong>98 (69%)</strong>
                  </div>
                  <div className="studio-kpi">
                    <span>Certificates</span>
                    <strong>98 issued</strong>
                  </div>
                </div>
                <div className="studio-pipeline">
                  <div className="studio-pipeline-item">
                    <span><CheckCircle2 size={15} className="text-emerald-600" /> Landing page &amp; custom registration form</span>
                    <Badge tone="green">Live</Badge>
                  </div>
                  <div className="studio-pipeline-item">
                    <span><QrCode size={15} className="text-indigo-600" /> Private QR admission passes &amp; PDF export</span>
                    <Badge tone="indigo">Active</Badge>
                  </div>
                  <div className="studio-pipeline-item">
                    <span><Award size={15} className="text-emerald-600" /> Public certificate verification registry</span>
                    <Badge tone="green">Verified</Badge>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="feature-grid" aria-label="Workspace capabilities">
          {features.map(({ Icon, title, detail }) => (
            <article key={title} className="feature-card">
              <span className="feature-icon"><Icon size={19} aria-hidden="true" /></span>
              <h2>{title}</h2>
              <p>{detail}</p>
            </article>
          ))}
        </section>
      </main>

      <footer className="home-footer">
        <Brand />
        <span>Event operations, attendance &amp; certification for organizing teams</span>
      </footer>
    </div>
  );
}
