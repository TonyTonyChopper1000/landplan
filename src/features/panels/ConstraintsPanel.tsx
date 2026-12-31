import { useProject, setParam } from '@/state/project';
import { useUi, type Tool } from '@/state/ui';
import { bufferSpec, lakeHa } from '@/engine/constraints';
import type { Constraint, ConstraintKind } from '@/engine/types';
import { Button, Caps, IconButton, NumberInput, Row, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';

const KINDS: { kind: ConstraintKind; label: string; draw: string; how: string }[] = [
  {
    kind: 'lake',
    label: 'Lake or tank',
    draw: 'Lake or tank',
    how: 'Click around the full tank level, then finish.',
  },
  {
    kind: 'nala',
    label: 'Nala or canal',
    draw: 'Nala or canal',
    how: 'Click along the centre line, then finish.',
  },
  {
    kind: 'ht',
    label: 'High-tension line',
    draw: 'High-tension line',
    how: 'Click along the line, then finish.',
  },
  {
    kind: 'rail',
    label: 'Railway boundary',
    draw: 'Railway boundary',
    how: 'Click along the railway land boundary, then finish.',
  },
  {
    kind: 'heritage',
    label: 'Protected monument',
    draw: 'Protected monument',
    how: 'Click once at the monument.',
  },
];

export function ConstraintsPanel() {
  const cs = useProject((s) => s.params.constraints);
  const credit = useProject((s) => s.params.countBufferAsOpen);
  const tool = useUi((s) => s.tool);
  const upd = (id: string, patch: Partial<Constraint>) =>
    setParam(
      'constraints',
      cs.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    );
  const active = KINDS.find((k) => k.kind === tool);
  return (
    <div>
      <Caps className="mb-1.5">Draw on the plan</Caps>
      <div className="grid gap-1">
        {KINDS.map((k) => (
          <Button
            key={k.kind}
            variant={tool === k.kind ? 'outline' : 'ghost'}
            aria-pressed={tool === k.kind}
            onClick={() =>
              useUi.setState({ tool: tool === k.kind ? 'select' : (k.kind as Tool), tab: 'studio' })
            }
            className="justify-start"
          >
            <Icon name={tool === k.kind ? 'edit' : 'plus'} size={16} /> {k.draw}
          </Button>
        ))}
      </div>
      {active && (
        <div className="mt-2 rounded bg-tint p-3 text-[14px]" role="status">
          {active.how} {active.kind !== 'heritage' && 'Double-click, press Enter or use Done to finish.'}
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => useUi.setState({ tool: 'select' })}
          >
            Stop drawing
          </Button>
        </div>
      )}
      <Caps className="mt-5">On this site</Caps>
      {cs.length === 0 ? (
        <p className="mt-1 text-[14px] text-muted">
          Nothing drawn yet. Each item keeps the buffer its rule asks for clear of plots.
        </p>
      ) : (
        <ul>
          {cs.map((c, i) => {
            const spec = bufferSpec(c);
            const label = KINDS.find((k) => k.kind === c.kind)?.label ?? c.kind;
            return (
              <li key={c.id} className="border-b border-line py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-[14px]">
                    <span className="font-medium">{label}</span>
                    <span className="num block text-[13px] text-muted">
                      {spec.label} <span className="code">{spec.rule}</span>
                    </span>
                  </div>
                  <IconButton
                    icon="trash"
                    label={`Remove ${label.toLowerCase()} ${i + 1}`}
                    className="-mt-1.5 -mr-2"
                    onClick={() =>
                      setParam(
                        'constraints',
                        cs.filter((x) => x.id !== c.id),
                      )
                    }
                  />
                </div>
                {c.kind === 'lake' && (
                  <Row label="Area of the whole lake">
                    <NumberInput
                      label="Area of the whole lake"
                      unit="ha"
                      step={0.5}
                      min={0}
                      value={Math.round(lakeHa(c) * 100) / 100}
                      onChange={(v) => upd(c.id, { lakeHa: v })}
                    />
                  </Row>
                )}
                {c.kind === 'nala' && (
                  <Row label="Width">
                    <NumberInput
                      label="Nala width"
                      unit="m"
                      step={0.5}
                      min={0}
                      value={c.widthM ?? 6}
                      onChange={(v) => upd(c.id, { widthM: v })}
                    />
                  </Row>
                )}
                {c.kind === 'ht' && (
                  <>
                    <Row label="Voltage">
                      <NumberInput
                        label="Voltage"
                        unit="kV"
                        step={1}
                        min={0}
                        value={c.voltageKv ?? 132}
                        onChange={(v) => upd(c.id, { voltageKv: v })}
                      />
                    </Row>
                    <Row label="Tower base width">
                      <NumberInput
                        label="Tower base width"
                        unit="m"
                        step={0.5}
                        min={0}
                        value={c.towerBase ?? 8}
                        onChange={(v) => upd(c.id, { towerBase: v })}
                      />
                    </Row>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Caps className="mt-5">Open space</Caps>
      <Toggle
        label="Count buffers toward open space"
        hint="Allowed by Rule 16(1)(e)(ii). Land under high-tension lines never counts."
        checked={credit}
        onChange={(v) => setParam('countBufferAsOpen', v)}
      />
    </div>
  );
}
