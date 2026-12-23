import { useState } from 'react';
import { Badge, Button } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import type { Rule } from '@/rules/regulations';
import { setParam, useProject } from '@/state/project';
import { useUi } from '@/state/ui';

const SRC: Record<Rule['sourceType'], string> = {
  official: 'Official source',
  'go-copy': 'Copy of the order',
  secondary: 'Secondary source',
};

const field = 'ctl h-9 w-full rounded border border-line-strong bg-surface px-2.5 text-[14px]';

/** One rule as a row: what it asks for, where that comes from, and which checks use it. */
export function RuleRow({ r }: { r: Rule }) {
  const overrides = useProject((s) => s.params.overrides);
  const ov = overrides[r.id];
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(ov?.value ?? '');
  const [why, setWhy] = useState(ov?.reason ?? '');
  return (
    <li className="grid gap-x-8 gap-y-2 border-b border-line py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <div>
        <h4 className="text-[16px] font-medium">{r.title}</h4>
        {r.valueLabel !== 'boolean' && (
          <p className="num mt-1 text-[15px] font-semibold text-action-ink">{r.valueLabel}</p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {r.status === 'conflict' && (
            <Badge tone="warn" icon="compare">
              Sources conflict
            </Badge>
          )}
          {r.status === 'verify' && (
            <Badge tone="warn" icon="info">
              Verify before use
            </Badge>
          )}
          {ov && <Badge icon="edit">Overridden: {ov.value}</Badge>}
        </div>
      </div>
      <div className="min-w-0">
        <p className="max-w-[70ch] text-[15px]">{r.summary}</p>
        <p className="mt-1.5 text-[14px] text-muted">
          {r.reference}. {SRC[r.sourceType]}, last checked {r.lastVerified}. Applies to{' '}
          {r.authorities.join(', ')}. <span className="code text-[12px]">{r.id}</span>
        </p>
        <div className="mt-2 -ml-2.5 flex flex-wrap items-center gap-1">
          <a
            href={r.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="ctl inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-[14px] text-action-ink hover:bg-sunken"
          >
            <Icon name="link" size={15} /> Read the source
          </a>
          {r.usedBy.length > 0 && (
            <Button
              size="sm"
              className="text-action-ink"
              onClick={() => useUi.setState({ tab: 'feasibility' })}
            >
              Used by {r.usedBy.length} {r.usedBy.length === 1 ? 'check' : 'checks'}
            </Button>
          )}
          <Button size="sm" className="text-action-ink" aria-expanded={edit} onClick={() => setEdit(!edit)}>
            {ov ? 'Change override' : 'Override'}
          </Button>
        </div>
        {edit && (
          <div className="mt-3 grid max-w-xl gap-2 rounded bg-sunken p-4">
            <p className="text-[14px] text-muted">
              An override marks the checks that use this rule as overridden, with your reason. It does not
              make them pass.
            </p>
            <input
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder="Your value"
              aria-label={`Override value for ${r.title}`}
              className={field}
            />
            <input
              value={why}
              onChange={(e) => setWhy(e.target.value)}
              placeholder="Reason"
              aria-label={`Override reason for ${r.title}`}
              className={field}
            />
            <div className="flex gap-2">
              <Button
                variant="primary"
                reason={!val.trim() ? 'Enter a value' : !why.trim() ? 'Give a reason' : null}
                onClick={() => {
                  setParam('overrides', { ...overrides, [r.id]: { value: val.trim(), reason: why.trim() } });
                  setEdit(false);
                }}
              >
                Apply override
              </Button>
              {ov && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setParam(
                      'overrides',
                      Object.fromEntries(Object.entries(overrides).filter(([k]) => k !== r.id)),
                    );
                    setVal('');
                    setWhy('');
                    setEdit(false);
                  }}
                >
                  Remove override
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
