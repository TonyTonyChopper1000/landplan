import { useMemo, useState } from 'react';
import { Button, Empty, Notice, Select } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { Page, Section } from '@/components/ui/page';
import { t } from '@/i18n';
import { PROFILES, profileOf } from '@/rules/profiles';
import {
  RULES,
  RULES_VERSION,
  STATES,
  type Rule,
  type RuleCategory,
  type StateId,
} from '@/rules/regulations';
import { useProject } from '@/state/project';
import { ConflictsLane } from './ConflictsLane';
import { RuleRow } from './RuleRow';
import { VastuSources } from '@/features/feasibility/VastuList';
import { SourceList } from './SourceList';

/** Rules for the land come first; rules for what is built on it are listed on their own. */
const LAND: RuleCategory[] = [
  'Open space',
  'Utilities & SI',
  'Roads',
  'Plots',
  'Buffers',
  'Mortgage',
  'NOCs',
  'Process',
];
const NAME: Partial<Record<RuleCategory, string>> = {
  'Utilities & SI': 'Utilities and social infrastructure',
  NOCs: 'No-objection certificates',
  'Built form': 'Buildings on plots',
};
const name = (c: RuleCategory) => NAME[c] ?? c;
const all = Array.from(new Set(RULES.map((r) => r.category))) as RuleCategory[];
const CATS = [...LAND.filter((c) => all.includes(c)), ...all.filter((c) => !LAND.includes(c))];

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
  const clear = () => {
    setQ('');
    setCat('all');
    setAuth('all');
    setStatus('all');
    setSrc('all');
  };
  return (
    <Page
      title="Regulations"
      lead={`${RULES.length} rules on file for ${Object.values(STATES)
        .map((s) => s.name)
        .join(' and ')}, version ${RULES_VERSION}. They ship with the app and are not updated live.`}
    >
      <Notice tone="warn">{t('app.rulesBanner')}</Notice>
      <ConflictsLane />
      <Section title="Rule library">
        {state !== 'all' && STATES[state].coverage === 'partial' && (
          <Notice className="mb-5">
            The {STATES[state].name} set is partial: {RULES.filter((r) => r.state === state).length} rules,
            all marked to verify. Checks without a {STATES[state].name} rule read “Not checked”. They never
            borrow another state&apos;s value. Road widths, buffers and setbacks in the drawing still use the
            Telangana defaults.
          </Notice>
        )}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(200px,1.6fr)_repeat(5,minmax(0,1fr))]">
          <label className="ctl flex h-9 items-center gap-2 rounded border border-line-strong bg-surface px-2.5 focus-within:outline-2 focus-within:outline-focus">
            <Icon name="search" size={16} className="text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search rules"
              aria-label="Search rules"
              className="w-full min-w-0 bg-transparent text-[14px] outline-none"
            />
          </label>
          <Select
            label="Topic"
            value={cat}
            onChange={setCat}
            options={[
              { value: 'all', label: 'All topics' },
              ...CATS.map((c) => ({ value: c, label: name(c) })),
            ]}
          />
          <Select
            label="State"
            value={state}
            onChange={(v) => (setState(v), setAuth('all'))}
            options={[
              { value: 'all', label: 'All states' },
              ...(Object.keys(STATES) as StateId[]).map((k) => ({ value: k, label: STATES[k].name })),
            ]}
          />
          <Select
            label="Authority"
            value={auth}
            onChange={setAuth}
            options={[
              { value: 'all', label: 'All authorities' },
              ...Object.values(PROFILES)
                .filter((p) => p.id !== 'CUSTOM' && (state === 'all' || p.state === state))
                .map((p) => ({ value: p.id, label: p.short })),
            ]}
          />
          <Select
            label="Status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'Any status' },
              { value: 'in-force', label: 'In force' },
              { value: 'conflict', label: 'Sources conflict' },
              { value: 'verify', label: 'To verify' },
            ]}
          />
          <Select
            label="Source"
            value={src}
            onChange={setSrc}
            options={[
              { value: 'all', label: 'Any source' },
              { value: 'official', label: 'Official' },
              { value: 'go-copy', label: 'Copy of the order' },
              { value: 'secondary', label: 'Secondary' },
            ]}
          />
        </div>
        <p className="num mt-3 text-[14px] text-muted" role="status">
          {list.length} {list.length === 1 ? 'rule' : 'rules'}
        </p>
        {!list.length && (
          <div className="mt-4">
            <Empty
              icon="search"
              title="No rule matches"
              action={
                <Button variant="outline" onClick={clear}>
                  Clear filters
                </Button>
              }
            />
          </div>
        )}
        {CATS.map((c) => {
          const rs = list.filter((r) => r.category === c);
          if (!rs.length) return null;
          return (
            <div key={c} className="mt-8">
              <h3 className="border-b border-line-strong pb-2 text-[17px] font-semibold">
                {name(c)} <span className="num font-normal text-muted">{rs.length}</span>
              </h3>
              <ul>
                {rs.map((r) => (
                  <RuleRow key={r.id} r={r} />
                ))}
              </ul>
            </div>
          );
        })}
      </Section>
      <Section
        id="sources"
        title="Where the rules come from"
        note="Every document the rule library cites. Open the original before you rely on a value."
      >
        <SourceList state={state === 'all' ? undefined : state} />
        <div className="mt-6">
          <VastuSources />
        </div>
      </Section>
    </Page>
  );
}
