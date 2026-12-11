import { lazy, StrictMode, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthLayout } from './layouts/AuthLayout.jsx';
import { GuestRoute, ProtectedRoute } from './layouts/guards.jsx';
import { WorkspaceLayout } from './layouts/WorkspaceLayout.jsx';
import { Dashboard } from './pages/Dashboard.jsx';
import { Events } from './pages/Events.jsx';
import { EventFormPage } from './pages/EventFormPage.jsx';
import { Participants } from './pages/Participants.jsx';
import { Loading } from './components/ui.jsx';
import { Home } from './pages/Home.jsx';
import { Login } from './pages/Login.jsx';
import { LandingEditor } from './pages/LandingEditor.jsx';
import { RegistrationFormEditor } from './pages/RegistrationFormEditor.jsx';
import { TicketCategories } from './pages/TicketCategories.jsx';
import { Publishing } from './pages/Publishing.jsx';
import { PublicEvent } from './pages/PublicEvent.jsx';
import { Settings } from './pages/Settings.jsx';
import { SignUp } from './pages/SignUp.jsx';
import { NotFound } from './pages/StatusPages.jsx';
import './styles.css';

const EventOverview = lazy(() => import('./pages/EventOverview.jsx'));

const Attendance = lazy(() => import('./pages/Attendance.jsx'));
const TicketDocument = lazy(() => import('./pages/TicketDocument.jsx'));
function App() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <>
      <a href="#main" className="skip-link">Skip to content</a>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/ticket/:id" element={<Suspense><TicketDocument /></Suspense>} />
        <Route path="/verify-certificate/:id" element={<Suspense><TicketDocument verify /></Suspense>} />
        <Route path="/event/:slug" element={<PublicEvent />} />
        <Route element={<GuestRoute />}>
          <Route element={<AuthLayout />}>
            <Route path="/signup" element={<SignUp />} />
            <Route path="/login" element={<Login />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<WorkspaceLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/events" element={<Events />} />
            <Route path="/events/new" element={<EventFormPage />} />
            <Route path="/events/:eventId" element={<Suspense fallback={<Loading label="Loading event overview." />}><EventOverview /></Suspense>} />
            <Route path="/events/:eventId/participants" element={<Participants />} />
            <Route path="/events/:eventId/edit" element={<EventFormPage />} />
            <Route path="/events/:eventId/attendance" element={<Suspense><Attendance /></Suspense>} />
            <Route path="/events/:eventId/landing-page" element={<LandingEditor />} />
            <Route path="/events/:eventId/registration-form" element={<RegistrationFormEditor />} />
            <Route path="/events/:eventId/tickets" element={<TicketCategories />} />
            <Route path="/events/:eventId/publishing" element={<Publishing />} />
            <Route path="/participants" element={<Events participantsOnly />} />
          </Route>
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode><BrowserRouter><AuthProvider><ToastProvider><App /></ToastProvider></AuthProvider></BrowserRouter></StrictMode>,
);
