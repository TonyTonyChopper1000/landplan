import { Select } from '@/components/ui/controls';
import type { DocStatus } from '@/engine/types';
import { DOCUMENT_CHECKS } from '@/rules/regulations';
import { setParam, useProject } from '@/state/project';

const OPTS: { value: DocStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'done', label: 'Done' },
  { value: 'na', label: 'Not applicable' },
];

export function DocChecks() {
  const docs = useProject((s) => s.params.documents);
  const set = (id: string, patch: Partial<{ status: DocStatus; note: string }>) =>
    setParam('documents', { ...docs, [id]: { ...(docs[id] ?? { status: 'pending', note: '' }), ...patch } });
  const done = DOCUMENT_CHECKS.filter((d) => docs[d.id]?.status === 'done').length;
  return (
    <>
      <p className="num text-[14px] text-muted">
        {done} of {DOCUMENT_CHECKS.length} done
      </p>
      <ul className="mt-2 border-t border-line-strong">
        {DOCUMENT_CHECKS.map((d) => {
          const cur = docs[d.id] ?? { status: 'pending' as DocStatus, note: '' };
          return (
            <li
              key={d.id}
              className="grid items-center gap-x-4 gap-y-2 border-b border-line py-3 md:grid-cols-[minmax(0,1fr)_150px_minmax(0,1fr)_auto]"
            >
              <span className="text-[15px]">
                {d.title}
                {d.rule && <span className="code ml-2 text-[12px] text-muted">{d.rule}</span>}
              </span>
              <Select
                label={`${d.title} status`}
                value={cur.status}
                options={OPTS}
                onChange={(v) => set(d.id, { status: v })}
              />
              <input
                aria-label={`${d.title} note`}
                value={cur.note}
                onChange={(e) => set(d.id, { note: e.target.value })}
                placeholder="Reference or note"
                className="ctl h-9 rounded border border-line-strong bg-surface px-2.5 text-[14px]"
              />
              <label
                className="ctl inline-flex h-9 cursor-pointer items-center rounded px-2.5 text-[14px] text-action-ink focus-within:outline-2 focus-within:outline-focus hover:bg-sunken"
                title="Adds the file name to the note. The file itself is not uploaded."
              >
                Note a file name
                <input
                  type="file"
                  className="sr-only"
                  onChange={(e) =>
                    e.target.files?.[0] &&
                    set(d.id, { note: `${cur.note ? `${cur.note}, ` : ''}${e.target.files[0].name}` })
                  }
                />
              </label>
            </li>
          );
        })}
      </ul>
    </>
  );
}
