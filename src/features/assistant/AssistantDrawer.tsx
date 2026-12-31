import { useEffect, useRef, useState } from 'react';
import { Button, Notice } from '@/components/ui/controls';
import type { Fix } from '@/engine/checks';
import { ACRE } from '@/engine/geometry';
import { applyPatch } from '@/lib/patch';
import { applyFix } from '@/state/actions';
import { computeCached, useDerived } from '@/state/derived';
import { undo, useProject } from '@/state/project';
import { useUi } from '@/state/ui';
import { askAssistant, type Answer } from './assistant';

type Msg = { role: 'user' | 'assistant'; text: string; answer?: Answer; failed?: string };

/** What a change does, worked out by the engine before it is applied. */
function Suggestion({ f }: { f: Fix }) {
  const params = useProject((s) => s.params);
  const now = useDerived((s) => s.layout);
  const failing = useDerived((s) => s.tally.failing);
  const [seen, setSeen] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const look = () => {
    const d = computeCached(applyPatch(params, f.patch));
    if (!d.layout || !now) return setSeen('This would leave no layout.');
    const dp = d.layout.plots.length - now.plots.length;
    setSeen(
      `${now.plots.length} plots become ${d.layout.plots.length}${dp ? ` (${dp > 0 ? '+' : ''}${dp})` : ''}. Failing checks go from ${failing} to ${d.tally.failing}.`,
    );
  };
  return (
    <li className="border-t border-line py-2.5">
      <div className="font-medium">{f.label}</div>
      {seen && !done && <p className="num text-[13px] text-muted">{seen}</p>}
      {done && <p className="text-[13px] text-pass-ink">Applied to your layout.</p>}
      <div className="mt-1.5 flex gap-1.5">
        {done ? (
          <Button size="sm" variant="outline" onClick={() => (undo(), setDone(false), setSeen(null))}>
            Undo
          </Button>
        ) : seen ? (
          <Button size="sm" variant="primary" onClick={() => (applyFix(f.patch, f.label), setDone(true))}>
            Apply
          </Button>
        ) : (
          <Button size="sm" variant="outline" onClick={look}>
            See what changes
          </Button>
        )}
      </div>
    </li>
  );
}

export function AssistantDrawer() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const checks = useDerived((s) => s.checks);
  const failing = checks.filter((c) => c.status === 'fail' || c.status === 'conflict' || c.status === 'warn');
  useEffect(() => end.current?.scrollIntoView({ block: 'nearest' }), [msgs, busy]);
  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setMsgs((m) => [...m, { role: 'user', text: question }]);
    setQ('');
    setBusy(true);
    const { layout, fin } = useDerived.getState();
    const p = useProject.getState().params;
    try {
      const answer = await askAssistant({
        question,
        checks: useDerived.getState().checks,
        summary: {
          plots: layout?.plots.length ?? 0,
          grossAcres: (layout?.gross ?? 0) / ACRE,
          saleablePct: layout ? (layout.plotted / layout.gross) * 100 : 0,
          marginPct: fin?.marginPct ?? 0,
          authority: p.site.authority,
        },
      });
      setMsgs((m) => [...m, { role: 'assistant', text: answer.text, answer }]);
    } catch {
      setMsgs((m) => [
        ...m,
        { role: 'assistant', text: 'That question could not be answered.', failed: question },
      ]);
    } finally {
      setBusy(false);
    }
  };
  const starters = [
    ...failing
      .slice(0, 4)
      .map((c) => `Why does ${c.title.toLowerCase()} ${c.status === 'conflict' ? 'conflict' : 'fail'}?`),
    'Summarise this layout',
  ];
  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto p-4 text-[15px]" aria-live="polite">
        <Notice tone="info">
          This is a preview, not a live AI. Answers are put together on this device from your check results
          and the rule library.
        </Notice>
        {!msgs.length && (
          <div>
            <p className="mb-1">Ask why a check fails, or start with one of these.</p>
            {starters.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void ask(s)}
                className="ctl block w-full border-t border-line py-2.5 text-left text-action-ink hover:bg-sunken"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className="ml-10 w-fit rounded-lg bg-sunken px-3 py-2">
              {m.text}
            </p>
          ) : (
            <div key={i} className="leading-relaxed">
              <p>{m.text}</p>
              {m.failed && (
                <Button size="sm" variant="outline" className="mt-2" onClick={() => void ask(m.failed!)}>
                  Try again
                </Button>
              )}
              {!!m.answer?.citations.length && (
                <p className="mt-1.5 text-[13px] text-muted">
                  Rules used: <span className="code">{m.answer.citations.join(', ')}</span>.{' '}
                  <button
                    type="button"
                    className="text-action-ink underline"
                    onClick={() => useUi.setState({ tab: 'regulations', drawer: 'none' })}
                  >
                    Read them
                  </button>
                </p>
              )}
              {!!m.answer?.fixes.length && (
                <ul className="mt-3">
                  {m.answer.fixes.map((f) => (
                    <Suggestion key={f.label} f={f} />
                  ))}
                </ul>
              )}
            </div>
          ),
        )}
        {busy && <p className="text-muted">Reading your checks…</p>}
        <div ref={end} />
      </div>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about a check"
          aria-label="Your question"
          className="ctl h-10 min-w-0 flex-1 rounded border border-line-strong bg-surface px-3 text-[15px]"
        />
        <Button
          type="submit"
          variant="primary"
          reason={busy ? 'Still answering' : q.trim() ? undefined : 'Type a question first'}
        >
          Ask
        </Button>
      </form>
    </div>
  );
}
