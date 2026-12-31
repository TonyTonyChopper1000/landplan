import type { Check, Fix } from '@/engine/checks';
import { RULES_BY_ID } from '@/rules/regulations';

export type AssistantContext = {
  question: string;
  checks: Check[];
  summary: { plots: number; grossAcres: number; saleablePct: number; marginPct: number; authority: string };
};
export type Answer = { text: string; fixes: Fix[]; citations: string[] };

/** Interface a real backend can implement. Today the answers are assembled here from the check results. */
export type AskAssistant = (ctx: AssistantContext) => Promise<Answer>;

function explain(c: Check): Answer {
  const rules = c.ruleIds.map((r) => RULES_BY_ID[r.split(':')[0]]).filter(Boolean);
  const src = rules.map((r) => `${r.id} (${r.reference})`).join(', ');
  const base =
    c.status === 'conflict'
      ? `“${c.title}” has two sources that disagree: ${src}. Choose one in Regulations and add a note. The choice is kept with the project.`
      : `“${c.title}” ${c.status === 'fail' ? 'fails' : 'needs action'}: it measures ${c.actual} and needs ${c.required}. Source: ${src}.`;
  const why = rules[0]?.summary ? ` The rule says: ${rules[0].summary}` : '';
  const note = c.note ? ` ${c.note}` : '';
  return { text: base + why + note, fixes: c.fixes ?? [], citations: c.ruleIds };
}

export const askAssistant: AskAssistant = async (ctx) => {
  await new Promise((r) => setTimeout(r, 380));
  const q = ctx.question.toLowerCase();
  const failing = ctx.checks.filter(
    (c) => c.status === 'fail' || c.status === 'warn' || c.status === 'conflict',
  );
  const named = ctx.checks.find(
    (c) =>
      q.includes(c.id) ||
      q.includes(c.title.toLowerCase().slice(0, 18)) ||
      c.ruleIds.some((r) => q.includes(r.toLowerCase())),
  );
  if (named) return explain(named);
  if (/(why|fail|fix|wrong|issue|problem)/.test(q) && failing.length) {
    const first = explain(failing[0]);
    const more =
      failing.length > 1
        ? ` ${failing.length - 1} other check${failing.length > 2 ? 's' : ''} also need attention: ${failing
            .slice(1, 4)
            .map((c) => c.title)
            .join('; ')}.`
        : '';
    return { ...first, text: first.text + more, fixes: failing.flatMap((c) => c.fixes ?? []).slice(0, 4) };
  }
  const open = ctx.checks.filter((c) => c.status === 'not-checked').length;
  const s = ctx.summary;
  return {
    text: `This ${s.grossAcres.toFixed(2)}-acre ${s.authority} layout has ${s.plots} plots covering ${s.saleablePct.toFixed(1)}% of the land, at a ${s.marginPct.toFixed(1)}% margin. ${failing.length ? `${failing.length} ${failing.length === 1 ? 'check needs' : 'checks need'} attention. Ask “why does it fail?”` : open ? `Nothing fails, but ${open} ${open === 1 ? 'item is' : 'items are'} not checked.` : 'All checks pass or do not apply.'} This is a yield study, not a submission drawing.`,
    fixes: [],
    citations: [],
  };
};
