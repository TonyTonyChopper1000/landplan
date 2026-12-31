import { useEffect, useState, type ReactNode } from 'react';
import { link, useRoute } from '@/router';
import { useUi } from '@/state/ui';
import { toggleTheme } from '@/state/actions';
import { cx, IconButton, LinkButton } from '@/components/ui/controls';
import { Modal } from '@/components/ui/overlays';

/** A parcel outline with one survey point. Reads at 16 px. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <path
        d="M3 20.5 5 8.5 16 5l5 15.5z"
        fill="var(--tint)"
        stroke="var(--action)"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="5" r="3.4" fill="var(--accent)" />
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

export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-start justify-between gap-x-10 gap-y-5 px-4 py-8 text-[14px] text-muted md:px-6">
        <Wordmark />
        <p className="max-w-[64ch] flex-1 basis-80">
          Layouts are yield studies and house plans are concept drawings. They are not submission or
          construction drawings. Rules change by government order, so check the current text and have a
          professional review every plan.
        </p>
        <nav aria-label="Reference" className="flex gap-5">
          <a
            {...link('/docs')}
            className="ctl inline-flex items-center text-ink underline-offset-4 hover:underline"
          >
            User guide
          </a>
          <a
            href="/v1/docs"
            className="ctl inline-flex items-center text-ink underline-offset-4 hover:underline"
          >
            API docs
          </a>
        </nav>
      </div>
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
