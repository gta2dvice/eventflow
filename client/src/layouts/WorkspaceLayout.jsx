import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  ChevronsUpDown,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Brand, Button, Modal } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getError } from '../services/api.js';

const links = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/events', label: 'My Events', Icon: CalendarDays },
  { to: '/participants', label: 'Participants', Icon: Users },
  { to: '/settings', label: 'Settings', Icon: Settings },
];

export function WorkspaceLayout() {
  const { organization, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const menuButton = useRef(null);
  const closeButton = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    if (!menu) return;
    closeButton.current?.focus();
    const desktop = window.matchMedia('(min-width: 901px)');
    const closeOnResize = () => { if (desktop.matches) setMenu(false); };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setMenu(false);
    };
    desktop.addEventListener('change', closeOnResize);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      desktop.removeEventListener('change', closeOnResize);
      window.removeEventListener('keydown', closeOnEscape);
      requestAnimationFrame(() => menuButton.current?.focus());
    };
  }, [menu]);

  async function signOut() {
    setLeaving(true);
    try {
      await logout();
      toast('You’re signed out.');
      navigate('/login', { replace: true });
    } catch (error) {
      toast(getError(error).message, 'error');
    } finally {
      setLeaving(false);
    }
  }

  const activeLabel = links.find(({ to }) => location.pathname.startsWith(to))?.label || 'Workspace';
  const SidebarIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className={`workspace ${collapsed ? 'workspace-collapsed' : ''}`}>
      {menu && (
        <button
          className="mobile-scrim"
          type="button"
          aria-label="Close workspace menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside id="workspace-navigation" className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
        <div className="sidebar-head">
          <Brand to="/dashboard" />
          <button
            type="button"
            className="icon-button mobile-close"
            ref={closeButton}
            aria-label="Close workspace menu"
            onClick={() => setMenu(false)}
          >
            <X size={20} />
          </button>
        </div>

        <p className="sidebar-section">Workspace</p>
        <nav aria-label="Workspace">
          {links.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className="side-link"
              title={label}
              onClick={() => setMenu(false)}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <Link to="/settings" className="sidebar-org-pill" onClick={() => setMenu(false)}>
            <Avatar organization={organization} />
            <span className="sidebar-org-meta">
              <strong>{organization.name}</strong>
              <small>Organization workspace</small>
            </span>
          </Link>
          <button
            className="side-link"
            type="button"
            title="Logout"
            onClick={() => { setMenu(false); setConfirming(true); }}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="workspace-body" inert={menu}>
        <header className="workspace-header">
          <div className="header-location">
            <button
              type="button"
              className="icon-button desktop-toggle"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-controls="workspace-navigation"
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((value) => !value)}
            >
              <SidebarIcon size={19} />
            </button>
            <button
              type="button"
              className="icon-button mobile-toggle"
              ref={menuButton}
              aria-label="Open workspace menu"
              aria-controls="workspace-navigation"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Menu size={21} />
            </button>
            <span>{activeLabel}</span>
          </div>
          <div className="header-actions">
            {location.pathname !== '/events/new' && (
              <Button to="/events/new" variant="secondary" size="sm" className="hidden sm:inline-flex">
                <Plus size={15} /> New event
              </Button>
            )}
            <Link to="/settings" className="account-link" aria-label="Organization settings">
              <Avatar organization={organization} />
              <span className="account-text">
                <strong>{organization.name}</strong>
                <small>Organization</small>
              </span>
              <ChevronsUpDown size={14} className="account-chevron" aria-hidden="true" />
            </Link>
          </div>
        </header>
        <main id="main" className="workspace-main">
          <Outlet />
        </main>
      </div>

      {confirming && (
        <Modal title="Sign out of EventFlow?" onClose={() => { if (!leaving) setConfirming(false); }}>
          <p className="muted">You can sign back in anytime to access your organization’s events and attendee records.</p>
          <div className="modal-actions">
            <Button variant="secondary" disabled={leaving} onClick={() => setConfirming(false)}>Stay signed in</Button>
            <Button loading={leaving} onClick={signOut}>Sign out</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
