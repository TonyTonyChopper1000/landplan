import { useState } from 'react';
import { Badge, Button, cx } from '@/components/ui/controls';
import { Section } from '@/components/ui/page';
import { choice } from '@/engine/checks';
import { appliesTo } from '@/rules/profiles';
import { CONFLICT_GROUPS, RULES_BY_ID } from '@/rules/regulations';
import { setParam, useProject } from '@/state/project';

function Group({ id }: { id: string }) {
  const params = useProject((s) => s.params);
  const g = CONFLICT_GROUPS[id];
  const current = choice(params, id);
  const saved = params.ruleChoices[id];
  const [note, setNote] = useState(saved?.note ?? '');
  const pick = (ruleId: string) =>
    setParam('ruleChoices', {
      ...params.ruleChoices,
      [id]: { ruleId, note, at: new Date().toISOString().slice(0, 16).replace('T', ' ') },
    });
  return (
    <div className="border-t border-line-strong py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`cf-${id}`} className="text-[17px] font-semibold">
          {g.title}
        </h3>
        {saved ? (
          <Badge tone="green" icon="check">
            You chose
          </Badge>
        ) : current ? (
          <Badge>From the authority profile</Badge>
        ) : (
          <Badge tone="warn" icon="compare">
            Not settled
          </Badge>
        )}
      </div>
      <div
        role="radiogroup"
        aria-labelledby={`cf-${id}`}
        className="mt-3 grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]"
      >
        {g.options.map((o) => {
          const r = RULES_BY_ID[o.ruleId.split(':')[0]];
          const on = current === o.ruleId;
          return (
            <button
              key={o.ruleId}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick(o.ruleId)}
              className={cx(
                'grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 rounded border p-3.5 text-left transition-colors duration-150',
                on ? 'border-action bg-tint' : 'border-line-strong bg-surface hover:bg-sunken',
              )}
            >
              <span
                aria-hidden
                className={cx(
                  'mt-1 h-4 w-4 rounded-full border-2 bg-surface',
                  on ? 'border-[5px] border-action' : 'border-line-strong',
                )}
              />
              <span>
                <span className="block text-[15px] font-medium">{o.label}</span>
                <span className="mt-1 block text-[14px] text-muted">{r?.reference}</span>
                <span className="code mt-1 block text-[12px] text-muted">
                  {o.ruleId.replace(':LRS', ' (LRS)')}
                </span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why this choice? Kept with the project."
          aria-label={`Note for ${g.title}`}
          className="ctl h-9 min-w-0 flex-1 basis-60 rounded border border-line-strong bg-surface px-2.5 text-[14px]"
        />
        <Button
          variant="outline"
          onClick={() => current && pick(current)}
          reason={
            !current
              ? 'Choose a rule first'
              : note === (saved?.note ?? '')
                ? 'The note has not changed'
                : null
          }
        >
          Save note
        </Button>
      </div>
      {saved && (
        <p className="num mt-2 text-[13px] text-muted">
          Chosen {saved.at}
          {saved.note ? `. “${saved.note}”` : ''}
        </p>
      )}
    </div>
  );
}

export function ConflictsLane() {
  // Only conflicts between rules of the project's own state pack that apply to its authority.
  const authority = useProject((s) => s.params.site.authority);
  const ids = Object.keys(CONFLICT_GROUPS).filter((id) =>
    CONFLICT_GROUPS[id].options.some((o) => appliesTo(o.ruleId.split(':')[0], authority)),
  );
  if (!ids.length) return null;
  return (
    <Section
      title="Where sources disagree"
      note="These rules give different values for the same thing. Compare them and choose which one this project follows."
    >
      {ids.map((id) => (
        <Group key={id} id={id} />
      ))}
    </Section>
  );
}
