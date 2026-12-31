// Every document the rules cite, built from the rule library itself so it cannot fall out of step.
import { Icon } from '@/components/ui/Icon';
import { RULES, STATES, type Rule, type StateId } from '@/rules/regulations';
import { profileOf } from '@/rules/profiles';

const KIND: Record<Rule['sourceType'], string> = {
  official: 'Official',
  'go-copy': 'Copies of government orders',
  secondary: 'Secondary, confirm with the authority',
};
const host = (u: string) => new URL(u).hostname.replace(/^www\./, '');

export function sources(state?: StateId) {
  const m = new Map<string, { url: string; kind: Rule['sourceType']; state: StateId; rules: Rule[] }>();
  for (const r of RULES) {
    if (state && r.state !== state) continue;
    const e = m.get(r.sourceUrl) ?? { url: r.sourceUrl, kind: r.sourceType, state: r.state, rules: [] };
    e.rules.push(r);
    m.set(r.sourceUrl, e);
  }
  return [...m.values()];
}

export function SourceList({ state }: { state?: StateId }) {
  const all = sources(state);
  return (
    <div className="space-y-6">
      {(Object.keys(KIND) as Rule['sourceType'][]).map((k) => {
        const list = all.filter((s) => s.kind === k);
        if (!list.length) return null;
        return (
          <div key={k}>
            <h3 className="text-[15px] font-semibold">{KIND[k]}</h3>
            <ul className="mt-1 !list-none !pl-0">
              {list.map((s) => {
                const who = Array.from(new Set(s.rules.flatMap((r) => r.authorities))).map(
                  (a) => profileOf(a).short,
                );
                return (
                  <li key={s.url} className="!my-0 border-b border-line py-3 text-[14px]">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex max-w-full items-start gap-1.5 text-[15px] font-medium text-action-ink underline underline-offset-3"
                    >
                      <Icon name="link" size={16} className="mt-1 shrink-0" />
                      <span className="min-w-0">
                        {Array.from(new Set(s.rules.map((r) => r.reference)))
                          .filter((x) => x !== '—')
                          .slice(0, 3)
                          .join('; ') || s.rules[0].title}
                      </span>
                    </a>
                    <p className="!mt-1 !mb-0 text-muted">
                      {host(s.url)}. Used for {who.join(', ')} in {STATES[s.state].name}:{' '}
                      {s.rules.map((r) => r.title.toLowerCase()).join('; ')}.
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
