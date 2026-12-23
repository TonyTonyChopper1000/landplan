import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, cx, LinkButton } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/overlays';
import { SiteFooter, SiteHeader } from '@/features/projects/PageChrome';
import { navigate } from '@/router';
import { SECTIONS_1 } from './content1';
import { SECTIONS_2 } from './content2';

export const SECTIONS = [...SECTIONS_1, ...SECTIONS_2];
const GROUPS = Array.from(new Set(SECTIONS.map((s) => s.group)));

function Contents({ active, go, big }: { active: string; go: (id: string) => void; big?: boolean }) {
  const [q, setQ] = useState('');
  const text = useRef<Record<string, string>>({});
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return SECTIONS;
    // Search what is on the page, so every word in the guide can be found.
    return SECTIONS.filter((x) =>
      (text.current[x.id] ??=
        document.getElementById(x.id)?.textContent?.toLowerCase() ?? x.title.toLowerCase()).includes(s),
    );
  }, [q]);
  return (
    <nav aria-label="Guide contents">
      <label className="ctl mb-5 flex h-10 items-center gap-2 rounded border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-focus">
        <Icon name="search" size={16} className="text-muted" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search the guide"
          aria-label="Search the guide"
          className="w-full min-w-0 bg-transparent text-[15px] outline-none"
        />
      </label>
      <p role="status" className={cx('mb-3 text-[14px] text-muted', !q.trim() && 'sr-only')}>
        {q.trim()
          ? shown.length
            ? `${shown.length} ${shown.length === 1 ? 'section mentions' : 'sections mention'} “${q.trim()}”`
            : `Nothing mentions “${q.trim()}”`
          : ''}
      </p>
      {GROUPS.map((g) => {
        const items = shown.filter((s) => s.group === g);
        if (!items.length) return null;
        return (
          <div key={g} className="mb-5">
            <h2 className="mb-1 text-[14px] font-semibold">{g}</h2>
            <ul>
              {items.map((s) => (
                <li key={s.id}>
                  <a
                    href={`/docs/${s.id}`}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                      e.preventDefault();
                      go(s.id);
                    }}
                    aria-current={active === s.id ? 'true' : undefined}
                    className={cx(
                      'ctl flex items-center rounded px-2 text-[15px]',
                      big ? 'min-h-11' : 'min-h-8 py-1',
                      active === s.id
                        ? 'bg-tint font-medium text-action-ink'
                        : 'text-muted hover:bg-sunken hover:text-ink',
                    )}
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

export function DocsPage({ section }: { section?: string }) {
  const [active, setActive] = useState(section ?? SECTIONS[0].id);
  const [menu, setMenu] = useState(false);
  // Pictures load after the first scroll and push the target down, so hold it until they settle or the reader moves.
  useEffect(() => {
    if (!section) return;
    const el = document.getElementById(section);
    if (!el) return;
    const jump = () => el.scrollIntoView({ block: 'start' });
    jump();
    const ro = new ResizeObserver(jump);
    ro.observe(document.querySelector('article')!);
    const stop = () => ro.disconnect();
    const t = setTimeout(stop, 2500);
    window.addEventListener('wheel', stop, { once: true, passive: true });
    window.addEventListener('touchstart', stop, { once: true, passive: true });
    window.addEventListener('keydown', stop, { once: true });
    return () => (stop(), clearTimeout(t));
  }, [section]);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (vis[0]) setActive(vis[0].target.id);
      },
      { rootMargin: '-180px 0px -60% 0px' },
    );
    SECTIONS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  const go = (id: string) => {
    setMenu(false);
    setActive(id);
    navigate(`/docs/${id}`);
  };
  const at = SECTIONS.find((s) => s.id === active);
  return (
    <div className="min-h-full bg-ground">
      <SiteHeader />
      <div className="sticky top-16 z-30 border-b border-line bg-ground px-4 py-1.5 lg:hidden">
        <Button onClick={() => setMenu(true)} className="-mx-2 max-w-full">
          <Icon name="list" />
          <span className="truncate">{at?.title}</span>
          <Icon name="down" size={16} />
        </Button>
      </div>
      <Modal open={menu} onClose={() => setMenu(false)} title="Contents">
        <Contents active={active} go={(id) => setTimeout(() => go(id), 30) && setMenu(false)} big />
      </Modal>
      <div className="mx-auto grid max-w-[1320px] gap-14 px-4 md:px-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="max-lg:hidden">
          <div className="sticky top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto py-8 pr-2 pl-0.5">
            <Contents active={active} go={go} />
          </div>
        </aside>
        <main id="main" className="min-w-0 py-8 md:py-12">
          <h1 className="font-display text-[32px] leading-tight font-bold md:text-[36px]">User guide</h1>
          <p className="mt-2 max-w-[60ch] text-[18px] text-muted">
            From a bare parcel to a checked layout, and from one plot to a house you can walk through.
          </p>
          <article className="docs-prose mt-10">
            {SECTIONS.map((s) => (
              <section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-t`}
                className="mb-12 scroll-mt-32 border-b border-line pb-10 last:border-0 lg:scroll-mt-20"
              >
                <h2 id={`${s.id}-t`}>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </article>
          <LinkButton to="/projects/new" variant="primary">
            Start a project
          </LinkButton>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
