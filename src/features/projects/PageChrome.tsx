import { useEffect, useState, type ReactNode } from 'react';
import { link, useRoute } from '@/router';
import { useUi } from '@/state/ui';
import { toggleTheme } from '@/state/actions';
import { cx, IconButton, LinkButton } from '@/components/ui/controls';
import { Modal } from '@/components/ui/overlays';
import '@/styles/site.css';

/** The logo's icon: a jaali star divided into plots and roads. The dark plots follow the text colour of the theme. */
export function Mark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="78 45 625 625" aria-hidden className="shrink-0">
      <path
        fill="var(--ink)"
        d="M172 153H300L391 65 398 72V357H332V267H172z M413 86 483 153H611V235H413z M172 273H321V399H113L82 368z M615 280 699 368 611 461V483H410V397L615 391z M410 493H611V582H483L410 650z M300 582H372V650z"
      />
      <path fill="var(--accent)" d="M122 408H257V582H172V460z M265 408H372V582H265z" />
      <path fill="#f8a755" d="M413 244H611V276L615 280V363L413 361z" />
    </svg>
  );
}

export function Wordmark({ compact }: { compact?: boolean }) {
  return (
    <a
      {...link('/')}
      className="ctl flex shrink-0 items-center gap-2 rounded whitespace-nowrap"
      aria-label="LandPlan Studio, home"
    >
      <Mark />
      <span
        className={cx('font-display text-[17px] font-bold tracking-[-0.02em]', compact && 'max-lg:sr-only')}
      >
        LandPlan Studio
      </span>
    </a>
  );
}

export function ThemeButton({ className }: { className?: string }) {
  const theme = useUi((s) => s.theme);
  return (
    <IconButton
      icon={theme === 'dark' ? 'sun' : 'moon'}
      label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
      onClick={toggleTheme}
      className={className}
    />
  );
}

const NAV = [
  { label: 'How it works', to: '/#how' },
  { label: 'Project types', to: '/#types' },
  { label: 'Rules', to: '/#rules' },
  { label: 'Docs', to: '/docs' },
  { label: 'Projects', to: '/projects' },
];

/** Jump to a section, whether or not the homepage is already open. */
const goTo = (to: string) => {
  const props = link(to);
  if (!to.startsWith('/#')) return props;
  return {
    href: to,
    onClick: (e: React.MouseEvent) => {
      if (window.location.pathname !== '/' || e.metaKey || e.ctrlKey || e.shiftKey) return props.onClick(e);
      e.preventDefault();
      history.replaceState(null, '', to);
      document.getElementById(to.slice(2))?.scrollIntoView({ behavior: 'smooth' });
    },
  };
};

/** True until the page has scrolled past its opening picture. */
function useAtTop(on: boolean) {
  const [top, setTop] = useState(on);
  useEffect(() => {
    if (!on) return;
    const read = () => setTop(window.scrollY < 24);
    read();
    window.addEventListener('scroll', read, { passive: true });
    return () => window.removeEventListener('scroll', read);
  }, [on]);
  return top;
}

/** `over` lets the header sit on a dark picture at the top of the page, then turn solid on scroll. */
export function SiteHeader({ action = true, over = false }: { action?: boolean; over?: boolean }) {
  const [open, setOpen] = useState(false);
  const clear = useAtTop(over);
  const route = useRoute();
  const here = (to: string) =>
    (route.name === 'docs' && to === '/docs') || (route.name === 'projects' && to === '/projects');
  return (
    <header
      data-scheme={clear ? 'dark' : undefined}
      className={cx(
        'sticky top-0 z-40 border-b text-ink transition-colors duration-200',
        clear ? 'border-transparent' : 'border-line bg-ground',
        over && '-mb-[65px]',
      )}
    >
      <div
        className={cx(
          'mx-auto flex h-16 max-w-[1320px] items-center gap-2 px-4 md:px-6',
          over && 'min-[1400px]:max-w-[92vw] min-[1400px]:px-0!',
        )}
      >
        <Wordmark />
        <nav aria-label="Main" className="ml-6 hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <a
              key={n.to}
              {...goTo(n.to)}
              aria-current={here(n.to) ? 'page' : undefined}
              className="ctl flex h-9 items-center rounded px-3 text-[15px] text-ink hover:bg-sunken aria-[current]:font-semibold aria-[current]:text-action-ink"
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div className="flex-1" />
        <ThemeButton className="max-sm:hidden" />
        {action && (
          <LinkButton
            to="/projects/new"
            variant={clear ? 'outline' : 'primary'}
            className={cx('max-[380px]:hidden', clear && 'bg-transparent')}
          >
            New project
          </LinkButton>
        )}
        <IconButton
          icon="menu"
          label="Open menu"
          expanded={open}
          onClick={() => setOpen(true)}
          className="lg:hidden"
        />
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Menu">
        <nav aria-label="Main" className="-mx-2 flex flex-col">
          {[...NAV, { label: 'New project', to: '/projects/new' }].map((n) => {
            const p = goTo(n.to);
            return (
              <a
                key={n.to}
                href={p.href}
                onClick={(e) => {
                  setOpen(false);
                  // Let the dialog give the page its scroll back first.
                  e.preventDefault();
                  const ev = {
                    ...e,
                    preventDefault: () => undefined,
                    metaKey: false,
                    ctrlKey: false,
                    shiftKey: false,
                    button: 0,
                  } as React.MouseEvent;
                  setTimeout(() => p.onClick(ev), 30);
                }}
                className="flex min-h-12 items-center rounded px-2 text-[17px] hover:bg-sunken"
              >
                {n.label}
              </a>
            );
          })}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex min-h-12 items-center rounded px-2 text-left text-[17px] hover:bg-sunken sm:hidden"
          >
            Switch between light and dark
          </button>
        </nav>
      </Modal>
    </header>
  );
}

/** Scroll to the section named in the address once the page has drawn. */
export function useHashScroll() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id || id.includes('=')) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView(), 60);
    return () => clearTimeout(t);
  }, []);
}

const FOOTER = [
  {
    title: 'Start',
    links: [
      { label: 'Plan a site', to: '/projects/new' },
      { label: 'Design a house', to: '/projects/new?type=house' },
      { label: 'Your projects', to: '/projects' },
    ],
  },
  { title: 'Explore', links: NAV.filter((n) => n.to.startsWith('/#')) },
  {
    title: 'Reference',
    links: [
      { label: 'User guide', to: '/docs' },
      { label: 'API docs', to: '/v1/docs' },
    ],
  },
];

/** Ends like the homepage opens: the name stands on the waterline and its outline lies below. */
export function SiteFooter() {
  return (
    <footer className="foot" data-scheme="dark">
      <div className="mx-auto grid max-w-[1320px] gap-x-16 gap-y-12 px-4 pt-16 md:px-6 md:pt-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <Mark size={56} />
          <p className="mt-6 max-w-[52ch] text-[14px] leading-relaxed text-muted">
            Layouts are yield studies and house plans are concept drawings. They are not submission or
            construction drawings. Rules change by government order, so check the current text and have a
            professional review every plan.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
          {FOOTER.map((g) => (
            <div key={g.title}>
              <h2 className="stone text-[22px]">{g.title}</h2>
              <ul className="mt-3">
                {g.links.map((n) => (
                  <li key={n.to}>
                    <a
                      {...(n.to.startsWith('/v1') ? { href: n.to } : goTo(n.to))}
                      className="ctl inline-flex min-h-11 items-center text-[16px] text-muted underline-offset-4 hover:text-ink hover:underline"
                    >
                      {n.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <svg viewBox="0 0 1200 262" className="foot-name" aria-hidden>
        <text x="600" y="148" textAnchor="middle" textLength="1150" lengthAdjust="spacingAndGlyphs">
          LandPlan Studio
        </text>
        <line x1="0" x2="1200" y1="152" y2="152" />
        <text
          x="600"
          y="148"
          textAnchor="middle"
          textLength="1150"
          lengthAdjust="spacingAndGlyphs"
          transform="translate(0 304) scale(1 -1)"
          className="foot-drawn"
        >
          LandPlan Studio
        </text>
      </svg>
    </footer>
  );
}

export function PageChrome({
  children,
  right,
  action = !right,
}: {
  children: ReactNode;
  right?: ReactNode;
  action?: boolean;
}) {
  return (
    <div className="flex min-h-full flex-col bg-ground">
      <SiteHeader action={action} />
      {right}
      <main id="main" className="flex-1">
        {children}
      </main>
    </div>
  );
}
