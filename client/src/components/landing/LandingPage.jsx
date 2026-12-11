import { CalendarDays, ExternalLink, MapPin, Video } from 'lucide-react';
import { sectionDefinitions } from '../../../../shared/landingPage.mjs';
import './landingPage.css';

function detailDate(event) {
  if (!event.startsAt) return '';
  try {
    const format = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: event.timeZone || 'UTC',
    });
    const starts = new Date(event.startsAt);
    const ends = new Date(event.endsAt);
    return ends > starts ? format.formatRange(starts, ends) : format.format(starts);
  } catch {
    return '';
  }
}

function webLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
}

function External({ url, children }) {
  const href = webLink(url);
  return href ? (
    <a className="lp-link" href={href} target="_blank" rel="noreferrer">
      {children} <ExternalLink size={14} aria-hidden="true" />
    </a>
  ) : null;
}

function Text({ children }) {
  return children ? <p className="lp-copy">{children}</p> : null;
}

function Cards({ items, kind }) {
  return (
    <div className={`lp-items lp-items-${kind}`}>
      {items.map((item, index) => (
        <div className="lp-item" key={index}>
          {(kind === 'schedule' ? item.time : item.role) && (
            <span className="lp-item-time">{kind === 'schedule' ? item.time : item.role}</span>
          )}
          <h3>{item.title || item.name}</h3>
          <Text>{item.description || item.bio}</Text>
          <External url={item.website}>Visit sponsor website</External>
        </div>
      ))}
    </div>
  );
}

function SectionContent({ type, content }) {
  const items = (content.items || []).filter((item) => Object.values(item).some(Boolean));
  switch (type) {
    case 'about':
      return <Text>{content.body}</Text>;
    case 'schedule':
    case 'speakers':
    case 'sponsors':
      return <Cards items={items} kind={type} />;
    case 'venue':
      return (
        <div className="grid gap-1.5">
          {content.name && <h3 className="font-bold text-base">{content.name}</h3>}
          <Text>{content.address}</Text>
          <Text>{content.details}</Text>
          <External url={content.mapUrl}>Open map</External>
        </div>
      );
    case 'faq':
      return (
        <div className="lp-faq">
          {items.map((item, index) => (
            <details key={index}>
              <summary>{item.question || 'Question'}</summary>
              <Text>{item.answer}</Text>
            </details>
          ))}
        </div>
      );
    case 'contact':
      return (
        <div className="grid gap-1.5">
          {content.name && <h3 className="font-bold text-base">{content.name}</h3>}
          {content.email && (
            <p>
              <a className="lp-link" href={'mailto:' + encodeURIComponent(content.email).replace('%40', '@')}>
                {content.email}
              </a>
            </p>
          )}
          {content.phone && (
            <p>
              <a className="lp-link" href={'tel:' + content.phone.replace(/[^+\d]/g, '')}>
                {content.phone}
              </a>
            </p>
          )}
          <Text>{content.details}</Text>
        </div>
      );
    default:
      return null;
  }
}

function hasContent(content) {
  return Object.values(content).some((value) =>
    Array.isArray(value) ? value.some((item) => Object.values(item).some(Boolean)) : Boolean(value),
  );
}

// Event data and page configuration are inputs so this also renders outside the editor.
export function LandingPage({ event, configuration, preview = false, showEmpty = false, registrationLink, children }) {
  const { theme } = configuration;
  const Heading = preview ? 'h2' : 'h1';
  const SectionHeading = preview ? 'h3' : 'h2';
  const date = detailDate(event);
  const PlaceIcon = event.mode === 'online' ? Video : MapPin;
  const color = /^#[0-9a-f]{6}$/i.test(theme.primaryColor) ? theme.primaryColor : '#3b44d1';

  return (
    <article className="lp-page" data-surface={theme.surface} data-font={theme.font} style={{ '--lp-accent': color }}>
      <header className="lp-hero" data-align={theme.heroAlignment}>
        {event.bannerUrl && <img className="lp-banner" src={event.bannerUrl} alt="" />}
        <div className="lp-hero-content">
          {event.logoUrl && <img className="lp-logo" src={event.logoUrl} alt="" />}
          {event.category && <p className="lp-category">{event.category}</p>}
          <Heading>{configuration.heading || event.name}</Heading>
          <Text>{configuration.description}</Text>
          {(date || event.mode) && (
            <div className="lp-meta">
              {date && (
                <span>
                  <CalendarDays size={16} aria-hidden="true" />
                  {date}{event.timeZone ? ' · ' + event.timeZone : ''}
                </span>
              )}
              {event.mode && (
                <span>
                  <PlaceIcon size={16} aria-hidden="true" />
                  {event.mode === 'online' ? 'Online event' : event.venue || 'In-person event'}
                </span>
              )}
            </div>
          )}
          {configuration.highlights.some(Boolean) && (
            <ul className="lp-highlights">
              {configuration.highlights.map((highlight, index) => (highlight ? <li key={index}>{highlight}</li> : null))}
            </ul>
          )}
          {registrationLink && (
            <a className="button lp-registration-link" href={registrationLink.href}>
              {registrationLink.label}
            </a>
          )}
        </div>
      </header>

      <div className="lp-sections-stack">
        {configuration.sections.map((section) => {
          const content = section.content || {};
          const filled = hasContent(content);
          if (!showEmpty && !filled) return null;
          return (
            <section key={section.sectionId} className="lp-section">
              <SectionHeading>{section.heading || sectionDefinitions[section.type]?.title}</SectionHeading>
              {filled ? <SectionContent type={section.type} content={content} /> : <span className="lp-empty">Add content in the editor.</span>}
            </section>
          );
        })}
      </div>
      {children}
    </article>
  );
}
