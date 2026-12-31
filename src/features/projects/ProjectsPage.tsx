import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Button,
  cx,
  Empty,
  IconButton,
  LinkButton,
  Notice,
  Segmented,
  Select,
  useStored,
} from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Confirm, MenuButton, Modal } from '@/components/ui/overlays';
import { checkState } from '@/lib/checkState';
import { crore, fmt2, fmtInt } from '@/lib/format';
import { len } from '@/house/drawing';
import { link } from '@/router';
import { PROFILES } from '@/rules/profiles';
import { PageChrome } from './PageChrome';
import { deleteProject, detectBackend, listProjects, renameProject, type Backend } from './repo';
import { ProjectThumb } from './thumb';
import { DEV_TYPES, kindInfo, type ProjectMeta } from './types';

export function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

const stateOf = (p: ProjectMeta) =>
  checkState(p.summary ? { failing: p.summary.failing, ...p.summary.checks } : null);

/** What each kind of project is best known by. */
function facts(p: ProjectMeta): [string, string][] {
  const s = p.summary;
  if (p.type === 'house') {
    const h = p.details?.house;
    if (!h) return [];
    return [
      ['Site', `${len(h.width, 'ft')} × ${len(h.depth, 'ft')}`],
      ['Bedrooms', String(h.bedrooms)],
      ['Floors', String(h.floors)],
    ];
  }
  const extent: [string, string] = [
    'Extent',
    s ? `${fmt2(s.gross / 4046.8564224)} acres` : `${p.details?.acres ?? '?'} acres`,
  ];
  if (!s) return [extent];
  if (s.units !== undefined) return [['Flats', fmtInt(s.units)], ['FSI', fmt2(s.fsi ?? 0)], extent];
  return [['Plots', fmtInt(s.plots)], ['Saleable', `${s.saleablePct.toFixed(1)}%`], extent];
}

function Check({ p }: { p: ProjectMeta }) {
  if (p.type === 'house')
    return (
      <span className="text-[14px] text-muted">
        {p.details?.house?.builtUp ? `Plan revision ${p.details.house.revision}` : 'No plan yet'}
      </span>
    );
  const s = stateOf(p);
  return (
    <span className="flex items-start gap-1.5 text-[14px]">
      <Icon
        name={s.icon}
        size={17}
        className={cx(
          'mt-0.5 shrink-0',
          s.tone === 'red'
            ? 'text-fail-ink'
            : s.tone === 'green'
              ? 'text-pass-ink'
              : s.tone === 'warn'
                ? 'text-warn-ink'
                : 'text-muted',
        )}
      />
      {s.label}
    </span>
  );
}

const DAY = 86400e3;

export function ProjectsPage() {
  const [items, setItems] = useState<ProjectMeta[] | null>(null);
  const [backend, setBackend] = useState<Backend | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const query = useDeferredValue(q.trim().toLowerCase());
  const [type, setType] = useState('all');
  const [auth, setAuth] = useState('all');
  const [when, setWhen] = useState('all');
  const [check, setCheck] = useState('all');
  const [sort, setSort] = useStored<string>('landplan:projects-sort', 'edited');
  const [layout, setLayout] = useStored<'grid' | 'list'>('landplan:projects-view', 'grid');
  const [gone, setGone] = useState<ProjectMeta | null>(null);
  const [naming, setNaming] = useState<ProjectMeta | null>(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [act, setAct] = useState<string | null>(null);
  const load = () => {
    setError(null);
    return listProjects()
      .then(setItems)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    void detectBackend().then(setBackend);
    void load();
  }, []);
  const shown = useMemo(() => {
    const list = (items ?? []).filter((p) => {
      const d = p.details;
      if (
        query &&
        ![p.name, d?.location, d?.village, d?.surveyNos].some((x) => x?.toLowerCase().includes(query))
      )
        return false;
      if (type !== 'all' && p.type !== type) return false;
      if (auth !== 'all' && d?.authority !== auth) return false;
      if (when !== 'all' && Date.now() - Date.parse(p.updatedAt) > Number(when) * DAY) return false;
      return check === 'all' || (p.type !== 'house' && stateOf(p).key === check);
    });
    const by: Record<string, (a: ProjectMeta, b: ProjectMeta) => number> = {
      edited: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      created: (a, b) => b.createdAt.localeCompare(a.createdAt),
      name: (a, b) => a.name.localeCompare(b.name, 'en-IN', { numeric: true }),
      size: (a, b) => (b.summary?.gross ?? 0) - (a.summary?.gross ?? 0),
    };
    return [...list].sort(by[sort] ?? by.edited);
  }, [items, query, type, auth, when, check, sort]);
  const latest = items?.length ? [...items].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] : null;
  const filtered = !!query || [type, auth, when, check].some((x) => x !== 'all');
  const auths = [...new Set((items ?? []).map((p) => p.details?.authority).filter(Boolean))];
  const clear = () => (setQ(''), setType('all'), setAuth('all'), setWhen('all'), setCheck('all'));
  const menu = (p: ProjectMeta) => (
    <MenuButton
      label={`${p.name} actions`}
      items={[
        { label: 'Rename', icon: 'edit', onSelect: () => (setName(p.name), setAct(null), setNaming(p)) },
        { label: 'Delete', icon: 'trash', danger: true, onSelect: () => (setAct(null), setGone(p)) },
      ]}
    >
      <IconButton icon="more" label={`More for ${p.name}`} />
    </MenuButton>
  );
  const attempt = async (f: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setAct(null);
    try {
      await f();
      await load();
      done();
    } catch (e) {
      setAct(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PageChrome>
      <div className="mx-auto max-w-[1320px] px-4 py-8 md:px-6 md:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[clamp(28px,3vw,36px)] font-bold">Projects</h1>
            <p className="mt-1 text-[15px] text-muted">
              {backend === 'cloud'
                ? 'Saved online'
                : backend
                  ? 'Saved on this device. Clearing this browser’s data removes them.'
                  : 'Checking where your projects are saved…'}
            </p>
          </div>
        </div>

        {error && (
          <Notice
            tone="fail"
            className="mt-6"
            action={
              <Button size="sm" variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            }
          >
            <strong>Projects could not be loaded.</strong> {error}. Nothing was changed.
          </Notice>
        )}
        {items === null && !error && (
          <div
            role="status"
            aria-label="Loading projects"
            className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3"
          >
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-64 rounded-lg" />
            ))}
          </div>
        )}
        {items?.length === 0 && (
          <div className="mt-10">
            <Empty
              icon="site"
              title="No projects yet"
              action={
                <span className="flex flex-wrap justify-center gap-2">
                  <LinkButton to="/projects/new" variant="primary">
                    Plan a site
                  </LinkButton>
                  <LinkButton to="/projects/new?type=house">Design a house</LinkButton>
                </span>
              }
            >
              Start with a piece of land to divide into plots, or with one site for a house.
            </Empty>
          </div>
        )}

        {latest && (
          <section
            aria-label="Continue"
            className="mt-7 grid items-center gap-5 border-y border-line py-5 sm:grid-cols-[240px_1fr_auto] md:gap-8"
          >
            <a {...link(`/projects/${latest.id}`)} tabIndex={-1} aria-hidden>
              <ProjectThumb meta={latest} className="h-36 rounded-md p-2 max-sm:h-44" />
            </a>
            <div className="min-w-0">
              <p className="text-[14px] text-muted">Last edited {ago(latest.updatedAt)}</p>
              <h2 className="mt-0.5 font-display text-[22px] font-semibold break-words">{latest.name}</h2>
              <p className="mt-1 text-[15px] text-muted">
                {[
                  kindInfo(latest.type).title,
                  ...facts(latest).map(([k, v]) => `${k.toLowerCase()} ${v}`),
                ].join(', ')}
              </p>
              <div className="mt-2">
                <Check p={latest} />
              </div>
            </div>
            <LinkButton to={`/projects/${latest.id}`} variant="primary" size="lg">
              Resume
            </LinkButton>
          </section>
        )}

        {!!items?.length && (
          <>
            <div className="mt-7 flex flex-wrap items-center gap-2" role="search">
              <label className="ctl flex h-10 min-w-0 flex-1 basis-60 items-center gap-2 rounded border border-line-strong bg-surface px-3 focus-within:outline-2 focus-within:outline-focus">
                <Icon name="search" size={17} className="text-muted" />
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  aria-label="Search projects"
                  placeholder="Name, place or survey number"
                  className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                />
              </label>
              <Select
                label="Type"
                className="w-auto"
                value={type}
                onChange={setType}
                options={[
                  { value: 'all', label: 'All types' },
                  ...[...DEV_TYPES, 'house'].map((k) => ({ value: k, label: kindInfo(k).title })),
                ]}
              />
              {auths.length > 1 && (
                <Select
                  label="Authority"
                  className="w-auto"
                  value={auth}
                  onChange={setAuth}
                  options={[
                    { value: 'all', label: 'All authorities' },
                    ...auths.map((a) => ({ value: a, label: PROFILES[a]?.short ?? a })),
                  ]}
                />
              )}
              <Select
                label="Last edited"
                className="w-auto"
                value={when}
                onChange={setWhen}
                options={[
                  { value: 'all', label: 'Edited any time' },
                  { value: '7', label: 'Last 7 days' },
                  { value: '30', label: 'Last 30 days' },
                  { value: '365', label: 'Last year' },
                ]}
              />
              <Select
                label="Check status"
                className="w-auto"
                value={check}
                onChange={setCheck}
                options={[
                  { value: 'all', label: 'Any check status' },
                  { value: 'fail', label: 'Has failures' },
                  { value: 'conflict', label: 'Has conflicts' },
                  { value: 'unchecked', label: 'Has unchecked items' },
                  { value: 'pass', label: 'All pass' },
                  { value: 'unknown', label: 'Not checked yet' },
                ]}
              />
              <Select
                label="Sort"
                className="w-auto"
                value={sort}
                onChange={setSort}
                options={[
                  { value: 'edited', label: 'Last edited first' },
                  { value: 'created', label: 'Newest first' },
                  { value: 'name', label: 'Name' },
                  { value: 'size', label: 'Largest first' },
                ]}
              />
              <Segmented
                label="Show as"
                value={layout}
                onChange={setLayout}
                options={[
                  { value: 'grid', label: 'Grid' },
                  { value: 'list', label: 'List' },
                ]}
              />
            </div>
            <p role="status" className="mt-3 text-[14px] text-muted">
              {filtered
                ? `${shown.length} of ${items.length} projects`
                : `${items.length} ${items.length === 1 ? 'project' : 'projects'}`}
              {filtered && (
                <button
                  type="button"
                  onClick={clear}
                  className="ctl ml-3 font-medium text-action-ink underline underline-offset-4"
                >
                  Clear filters
                </button>
              )}
            </p>
            {!shown.length && (
              <Empty icon="search" title="Nothing matches">
                Try fewer words or clear the filters.
              </Empty>
            )}
            {layout === 'grid' ? (
              <ul className="mt-4 grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                {shown.map((p) => (
                  <li key={p.id} className="group flex flex-col">
                    <a {...link(`/projects/${p.id}`)} tabIndex={-1} aria-hidden>
                      <ProjectThumb
                        meta={p}
                        className="h-48 rounded-md border border-line p-3 transition-colors duration-150 group-hover:border-line-strong"
                      />
                    </a>
                    <div className="mt-3 flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <a
                          {...link(`/projects/${p.id}`)}
                          className="font-display text-[18px] leading-snug font-semibold break-words hover:underline"
                        >
                          {p.name}
                        </a>
                        <p className="text-[14px] text-muted">
                          {[kindInfo(p.type).title, p.details?.location].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      {menu(p)}
                    </div>
                    <dl className="num mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
                      {facts(p).map(([k, v]) => (
                        <div key={k} className="flex gap-1.5">
                          <dt className="text-muted">{k}</dt>
                          <dd className="font-medium">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="mt-2 flex items-start justify-between gap-3">
                      <Check p={p} />
                      <span className="shrink-0 text-[13px] text-muted">{ago(p.updatedAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="mt-4 divide-y divide-line border-y border-line">
                {shown.map((p) => (
                  <li
                    key={p.id}
                    className="grid grid-cols-[72px_1fr_auto] items-center gap-4 py-3 lg:grid-cols-[72px_minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_110px_auto]"
                  >
                    <ProjectThumb meta={p} className="h-14 rounded-sm p-1" />
                    <div className="min-w-0">
                      <a
                        {...link(`/projects/${p.id}`)}
                        className="text-[16px] font-semibold break-words hover:underline"
                      >
                        {p.name}
                      </a>
                      <p className="truncate text-[14px] text-muted">
                        {[kindInfo(p.type).title, p.details?.location].filter(Boolean).join(', ')}
                      </p>
                    </div>
                    <span className="num text-[14px] max-lg:hidden">
                      {facts(p)
                        .map(([k, v]) => `${k} ${v}`)
                        .join(', ')}
                      {p.summary && p.type !== 'house' && (
                        <span className="block text-muted">Schedule value {crore(p.summary.revenue)}</span>
                      )}
                    </span>
                    <span className="max-lg:hidden">
                      <Check p={p} />
                    </span>
                    <span className="text-[14px] text-muted max-lg:hidden">{ago(p.updatedAt)}</span>
                    {menu(p)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
      <Confirm
        open={!!gone}
        onClose={() => setGone(null)}
        busy={busy}
        danger
        title={`Delete ${gone?.name}?`}
        confirm="Delete project"
        onConfirm={() =>
          gone &&
          void attempt(
            () => deleteProject(gone.id),
            () => setGone(null),
          )
        }
      >
        All its scenarios and house plans are deleted, and any buyer link to it stops working. This cannot be
        undone.
        {act && (
          <Notice tone="fail" className="mt-3">
            Not deleted: {act}
          </Notice>
        )}
      </Confirm>
      <Modal
        open={!!naming}
        onClose={() => setNaming(null)}
        title="Rename project"
        footer={
          <Button
            variant="primary"
            busy={busy}
            reason={name.trim() ? null : 'Enter a name'}
            onClick={() =>
              naming &&
              void attempt(
                () => renameProject(naming.id, name.trim()),
                () => setNaming(null),
              )
            }
          >
            Save name
          </Button>
        }
      >
        <input
          autoFocus
          aria-label="Project name"
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
          className="ctl mt-2 h-10 w-full rounded border border-line-strong bg-surface px-3"
        />
        {act && (
          <Notice tone="fail" className="mt-3">
            Not renamed: {act}
          </Notice>
        )}
      </Modal>
    </PageChrome>
  );
}
