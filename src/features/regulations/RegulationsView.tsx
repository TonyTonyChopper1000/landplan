import { useMemo, useState } from 'react';
import { RULES, RULES_VERSION, STATES, type Rule, type RuleCategory, type StateId } from '@/rules/regulations';
import { PROFILES, profileOf } from '@/rules/profiles';
import { useProject } from '@/state/project';
import { Button, Select } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { toast } from '@/state/ui';
import { t } from '@/i18n';
import { ConflictsLane } from './ConflictsLane';
import { RuleCard } from './RuleCard';

const CATS = Array.from(new Set(RULES.map((r) => r.category))) as RuleCategory[];

export function RegulationsView() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<'all' | RuleCategory>('all');
  const current = useProject((s) => s.params.site.authority);
  // Open on the project's own state so other states' rules don't crowd the list.
  const [state, setState] = useState<'all' | StateId>(() => profileOf(current).state);
  const [auth, setAuth] = useState<string>('all');
  const [status, setStatus] = useState<'all' | Rule['status']>('all');
  const [src, setSrc] = useState<'all' | Rule['sourceType']>('all');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return RULES.filter(
      (r) =>
        (cat === 'all' || r.category === cat) &&
        (state === 'all' || r.state === state) &&
        (auth === 'all' || r.authorities.includes(auth)) &&
        (status === 'all' || r.status === status) &&
        (src === 'all' || r.sourceType === src) &&
        (!s || `${r.id} ${r.title} ${r.reference} ${r.summary}`.toLowerCase().includes(s)),
    );
  }, [q, cat, auth, status, src, state]);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-[1280px] space-y-5 p-4 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Regulations</h1>
            <p className="num text-[12px] text-lane-dim">
              {RULES.length} rules across {Object.keys(STATES).length} state packs · version {RULES_VERSION}
            </p>
          </div>
          <Button variant="outline" onClick={() => toast('Live rule updates arrive with the backend phase. Rules ship as versioned seed data.')}>
            <Icon name="rotate" size={13} /> Update rules
          </Button>
        </div>
        <div role="note" className="flex items-start gap-2 rounded-[4px] border border-signal/50 bg-signal/5 p-3 text-[12.5px]">
          <Icon name="alert" size={16} className="mt-0.5 shrink-0 text-signal" />
          <span>{t('app.rulesBanner')}</span>
        </div>
        <ConflictsLane />
        <section className="space-y-3">
          {state !== 'all' && STATES[state].coverage === 'partial' && (
            <p role="note" className="rounded-[4px] border border-line bg-asphalt-2 p-2.5 text-[12px] text-lane-dim">
              The {STATES[state].name} pack is partial ({RULES.filter((r) => r.state === state).length} rules, all marked Verify). Checks without a {STATES[state].name} rule show
              “not checked” rather than borrowing another state&apos;s values. Layout geometry (road widths by length, buffers, setbacks) still uses the Telangana defaults until the pack covers them.
            </p>
          )}
          <div className="grid gap-2 md:grid-cols-[1fr_repeat(5,150px)]">
            <label className="flex h-7 items-center gap-2 rounded-[4px] border border-line bg-asphalt px-2 focus-within:border-signal">
              <Icon name="search" size={13} className="text-lane-dim" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search id, title, GO…" aria-label="Search rules" className="w-full bg-transparent text-[12px] outline-none" />
            </label>
            <Select label="Category" value={cat} onChange={setCat} options={[{ value: 'all', label: 'All categories' }, ...CATS.map((c) => ({ value: c, label: c }))]} />
            <Select label="State" value={state} onChange={(v) => (setState(v), setAuth('all'))} options={[{ value: 'all', label: 'All states' }, ...(Object.keys(STATES) as StateId[]).map((k) => ({ value: k, label: STATES[k].name }))]} />
            <Select
              label="Authority"
              value={auth}
              onChange={setAuth}
              options={[{ value: 'all', label: 'All authorities' }, ...Object.values(PROFILES).filter((p) => p.id !== 'CUSTOM' && (state === 'all' || p.state === state)).map((p) => ({ value: p.id, label: p.short }))]}
            />
            <Select label="Status" value={status} onChange={setStatus} options={[{ value: 'all', label: 'Any status' }, { value: 'in-force', label: 'In force' }, { value: 'conflict', label: 'Conflict' }, { value: 'verify', label: 'Verify' }]} />
            <Select label="Source type" value={src} onChange={setSrc} options={[{ value: 'all', label: 'Any source' }, { value: 'official', label: 'Official' }, { value: 'go-copy', label: 'GO copy' }, { value: 'secondary', label: 'Secondary' }]} />
          </div>
          <p className="num text-[11px] text-lane-dim">{list.length} shown</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((r) => (
              <RuleCard key={r.id} r={r} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
