import * as Slider from '@radix-ui/react-slider';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { link } from '@/router';
import { Icon, type IconName } from './Icon';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

export type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'signal' | 'blue';
type Size = 'sm' | 'md' | 'lg';

export const buttonClass = (variant: Variant = 'ghost', size: Size = 'md', extra?: string) =>
  cx(
    'ctl inline-flex shrink-0 items-center justify-center gap-2 rounded font-medium whitespace-nowrap transition-colors duration-150 select-none active:translate-y-px disabled:active:translate-y-0 disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50',
    size === 'sm'
      ? 'h-8 px-2.5 text-[14px]'
      : size === 'lg'
        ? 'h-12 px-5 text-[16px]'
        : 'h-9 px-3 text-[14px]',
    variant === 'ghost' && 'text-ink hover:bg-sunken aria-pressed:bg-tint aria-pressed:text-action-ink',
    (variant === 'outline' || variant === 'blue') &&
      'border border-line-strong bg-surface text-ink hover:bg-sunken aria-pressed:border-action aria-pressed:bg-tint aria-pressed:text-action-ink',
    (variant === 'primary' || variant === 'signal') && 'bg-action text-on-action hover:bg-action-hover',
    variant === 'danger' && 'border border-fail bg-surface text-fail-ink hover:bg-fail hover:text-white',
    extra,
  );

export function Button({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  title,
  disabled,
  reason,
  busy,
  className,
  type = 'button',
  ref,
  ...aria
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: Variant;
  size?: Size;
  title?: string;
  disabled?: boolean;
  /** Why it cannot be used now. Stays focusable so the reason can be read. */ reason?: string | null;
  busy?: boolean;
  className?: string;
  type?: 'button' | 'submit';
  ref?: Ref<HTMLButtonElement>;
  'aria-pressed'?: boolean;
  'aria-expanded'?: boolean;
  'aria-label'?: string;
  'aria-controls'?: string;
  autoFocus?: boolean;
}) {
  return (
    <button
      ref={ref}
      type={type}
      title={reason ?? title}
      disabled={disabled && !reason}
      aria-disabled={reason ? true : undefined}
      aria-busy={busy || undefined}
      onClick={reason || busy ? (e) => e.preventDefault() : onClick}
      className={buttonClass(variant, size, className)}
      {...aria}
    >
      {busy && <Icon name="busy" size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function LinkButton({
  to,
  children,
  variant = 'outline',
  size = 'md',
  className,
}: {
  to: string;
  children: ReactNode;
  variant?: Variant;
  size?: Size;
  className?: string;
}) {
  return (
    <a {...link(to)} className={buttonClass(variant, size, className)}>
      {children}
    </a>
  );
}

/** Square icon button. The label is always there for screen readers and as a tooltip. */
export function IconButton({
  icon,
  label,
  shortcut,
  onClick,
  pressed,
  expanded,
  disabled,
  reason,
  className,
  size = 18,
  ref,
}: {
  icon: IconName;
  label: string;
  shortcut?: string;
  onClick?: () => void;
  pressed?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  reason?: string | null;
  className?: string;
  size?: number;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={reason ?? (shortcut ? `${label} (${shortcut})` : label)}
      aria-pressed={pressed}
      aria-expanded={expanded}
      disabled={disabled && !reason}
      aria-disabled={reason ? true : undefined}
      onClick={reason ? undefined : onClick}
      className={cx(
        'ctl inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-ink transition-colors duration-150 hover:bg-sunken disabled:opacity-40 aria-disabled:opacity-40 aria-pressed:bg-tint aria-pressed:text-action-ink',
        className,
      )}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

/** Text typed into the settings search. Fields that match mark themselves; tokens.css hides the rest. */
export const FieldSearch = createContext('');
const useMatch = (...words: (string | undefined)[]) => {
  const q = useContext(FieldSearch).trim().toLowerCase();
  return q && words.some((w) => w?.toLowerCase().includes(q)) ? '' : undefined;
};

/** Quiet section label in sentence case. */
export function Caps({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('label', className)}>{children}</div>;
}

export function NumberInput({
  value,
  onChange,
  step = 1,
  min,
  max,
  unit,
  label,
  className,
  id,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  unit?: string;
  label: string;
  className?: string;
  id?: string;
  disabled?: boolean;
}) {
  const [txt, setTxt] = useState(String(value));
  const [clamped, setClamped] = useState<string | null>(null);
  const seen = useRef(value);
  useEffect(() => {
    seen.current = value;
    setTxt(String(Math.round(value * 1000) / 1000));
  }, [value]);
  const commit = () => {
    const v = Number(txt);
    if (txt.trim() === '' || !Number.isFinite(v)) return setTxt(String(value));
    const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
    setClamped(
      c !== v ? `${c === min ? 'Smallest' : 'Largest'} allowed is ${c}${unit ? ` ${unit}` : ''}` : null,
    );
    if (c !== seen.current) onChange(c);
    else setTxt(String(c));
  };
  return (
    <span className={cx('inline-flex flex-col', className)}>
      <span className="flex items-center gap-1.5">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          aria-label={unit ? `${label}, ${unit}` : label}
          disabled={disabled}
          className="ctl num h-9 w-full min-w-0 rounded border border-line-strong bg-surface px-2.5 text-right text-[14px] text-ink outline-offset-0 focus-visible:outline-2 focus-visible:outline-focus disabled:bg-sunken disabled:text-muted"
          value={txt}
          step={step}
          min={min}
          max={max}
          onChange={(e) => setTxt(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        {unit && <span className="min-w-6 shrink-0 text-[13px] text-muted">{unit}</span>}
      </span>
      {clamped && (
        <span role="status" className="mt-1 text-[12px] text-warn-ink">
          {clamped}
        </span>
      )}
    </span>
  );
}

/** Label, number and slider. Typing and dragging do the same thing. */
export function Field({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
}) {
  const id = useId();
  const match = useMatch(label, hint);
  return (
    <div
      data-match={match}
      className="grid grid-cols-[minmax(0,1fr)_132px] items-center gap-x-3 gap-y-1 py-2"
    >
      <label htmlFor={id} className="text-[14px] text-ink">
        {label}
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </label>
      <NumberInput
        id={id}
        label={label}
        value={value}
        onChange={onChange}
        step={step}
        min={min}
        max={max}
        unit={unit}
      />
      <Slider.Root
        className="relative col-span-2 flex h-6 touch-none items-center select-none"
        value={[Math.min(max, Math.max(min, value))]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
      >
        <Slider.Track className="relative h-1 grow rounded-full bg-line">
          <Slider.Range className="absolute h-full rounded-full bg-action" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={`${label} slider`}
          className="block h-4 w-4 rounded-full border-2 border-action bg-surface outline-none focus-visible:outline-2 focus-visible:outline-focus"
        />
      </Slider.Root>
    </div>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
  disabled?: boolean;
}) {
  const match = useMatch(label, hint);
  return (
    <label
      data-match={match}
      className={cx(
        'ctl flex cursor-pointer items-center justify-between gap-4 py-2 text-[14px]',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <span>
        {label}
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative h-6 w-10 shrink-0 rounded-full border transition-colors duration-150',
          checked ? 'border-action bg-action' : 'border-line-strong bg-sunken',
        )}
      >
        <span
          className={cx(
            'absolute top-[3px] h-4 w-4 rounded-full transition-[left] duration-150',
            checked ? 'left-[19px] bg-on-action' : 'left-[3px] bg-line-strong',
          )}
        />
      </button>
    </label>
  );
}

/** One choice of a few. Arrow keys move between options, as in a native radio group. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  size = 'md',
}: {
  value: T;
  options: { value: T; label: string; icon?: IconName; disabled?: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const match = useMatch(label, ...options.map((o) => o.label));
  const move = (e: React.KeyboardEvent) => {
    const d =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const open = options.filter((o) => !o.disabled);
    const i = (open.findIndex((o) => o.value === value) + d + open.length) % open.length;
    onChange(open[i].value);
    ref.current?.querySelector<HTMLButtonElement>(`[data-v="${open[i].value}"]`)?.focus();
  };
  return (
    <div
      ref={ref}
      data-match={match}
      role="radiogroup"
      aria-label={label}
      onKeyDown={move}
      className={cx('flex rounded bg-sunken p-1', className)}
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            data-v={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            aria-disabled={o.disabled ? true : undefined}
            title={o.disabled}
            onClick={() => !o.disabled && onChange(o.value)}
            className={cx(
              'ctl flex flex-1 items-center justify-center gap-1.5 rounded-sm px-3 text-[14px] whitespace-nowrap transition-colors duration-150',
              size === 'sm' ? 'h-7' : 'h-8',
              on
                ? 'bg-surface font-medium text-ink shadow-[0_1px_2px_rgb(23_40_36/0.14)]'
                : 'text-muted hover:text-ink',
              o.disabled && 'opacity-45',
            )}
          >
            {o.icon && <Icon name={o.icon} size={16} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  id,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
  id?: string;
}) {
  return (
    <span
      className={cx(
        'ctl relative flex h-9 items-center rounded border border-line-strong bg-surface focus-within:outline-2 focus-within:outline-focus',
        className,
      )}
    >
      <select
        id={id}
        aria-label={label}
        className="h-full w-full appearance-none truncate rounded bg-transparent pr-8 pl-2.5 text-[14px] text-ink outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-surface text-ink">
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="down" size={16} className="pointer-events-none absolute right-2 text-muted" />
    </span>
  );
}

export function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  const match = useMatch(label, hint);
  return (
    <div
      data-match={match}
      className="grid grid-cols-[minmax(0,1fr)_132px] items-center gap-3 py-2 text-[14px]"
    >
      <span>
        {label}
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <div>{children}</div>
    </div>
  );
}

export type Tone = 'dim' | 'green' | 'red' | 'blue' | 'signal' | 'unk' | 'warn';
/** Status in words with an icon; colour only repeats what the words say. */
export function Badge({
  children,
  tone = 'dim',
  className,
  icon,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  icon?: IconName;
}) {
  const c = {
    dim: 'text-muted',
    green: 'text-pass-ink',
    red: 'text-fail-ink',
    blue: 'text-info',
    signal: 'text-action-ink',
    unk: 'text-muted',
    warn: 'text-warn-ink',
  }[tone];
  return (
    <span
      className={cx(
        'inline-flex h-6 items-center gap-1 rounded-sm bg-sunken px-2 text-[13px] leading-none font-medium whitespace-nowrap',
        c,
        className,
      )}
    >
      {icon && <Icon name={icon} size={14} />}
      {children}
    </span>
  );
}

/** A figure that flashes once when it changes. The number itself never spins. */
export function Figure({
  children,
  watch,
  className,
}: {
  children: ReactNode;
  watch: string | number;
  className?: string;
}) {
  const [k, setK] = useState(0);
  const old = useRef(watch);
  useEffect(() => {
    if (old.current !== watch) {
      old.current = watch;
      setK((n) => n + 1);
    }
  }, [watch]);
  return (
    <span key={k} className={cx('num', k > 0 && 'figure-changed', className)}>
      {children}
    </span>
  );
}

export function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: IconName;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg bg-sunken p-6 sm:p-8">
      <Icon name={icon} size={24} className="text-muted" />
      <div className="font-display text-[20px] font-semibold">{title}</div>
      {children && <div className="max-w-[60ch] text-[15px] text-muted">{children}</div>}
      {action}
    </div>
  );
}

export function Notice({
  tone = 'info',
  children,
  action,
  className,
}: {
  tone?: 'info' | 'warn' | 'fail' | 'pass';
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const icon: IconName = tone === 'info' ? 'info' : tone === 'pass' ? 'check' : 'alert';
  const c = { info: 'text-info', warn: 'text-warn-ink', fail: 'text-fail-ink', pass: 'text-pass-ink' }[tone];
  return (
    <div
      role={tone === 'fail' ? 'alert' : 'status'}
      className={cx('flex items-start gap-3 rounded bg-sunken px-3 py-2.5 text-[14px]', className)}
    >
      <Icon name={icon} size={18} className={cx('mt-px', c)} />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

/** Choice remembered between visits, falling back quietly when storage is off. */
export function useStored<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      return (localStorage.getItem(`landplan:${key}`) as T | null) ?? initial;
    } catch {
      return initial;
    }
  });
  return [
    v,
    (n) => {
      setV(n);
      try {
        localStorage.setItem(`landplan:${key}`, n);
      } catch {
        /* private mode */
      }
    },
  ];
}
