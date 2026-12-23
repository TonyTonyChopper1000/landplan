// Date, time and what the sun is doing. The massing view and the renderer both use it.
import { useId } from 'react';
import { Segmented } from '@/components/ui/controls';
import { istDate } from './sun';

const YEAR = new Date().getFullYear();
export const isoOf = (day: number) => istDate(day, 720, YEAR).toISOString().slice(0, 10);
export const dayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1;
};
export const clock = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;
export const dateWords = (day: number) =>
  istDate(day, 720, YEAR).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Asia/Kolkata',
  });
const WAY = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const wayOf = (az: number) => WAY[Math.round((((az % 360) + 360) % 360) / 45) % 8];
export const sunWords = (s: { elevation: number; azimuth: number }) =>
  s.elevation <= 0
    ? 'The sun is below the horizon'
    : `Sun ${Math.round(s.elevation)}° up, in the ${wayOf(s.azimuth)}`;

const QUICK = [
  { value: 'mar', label: 'Equinox', day: 79 },
  { value: 'jun', label: 'June', day: 172 },
  { value: 'dec', label: 'December', day: 355 },
];

export function Daylight({
  day,
  minutes,
  sun,
  place,
  assumed,
  onChange,
}: {
  day: number;
  minutes: number;
  sun: { elevation: number; azimuth: number };
  place: string;
  assumed: boolean;
  onChange: (p: { day?: number; minutes?: number }) => void;
}) {
  const id = useId();
  const input = 'ctl num h-9 w-full rounded border border-line-strong bg-surface px-2.5 text-[14px] text-ink';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-[13px]" htmlFor={`${id}d`}>
          Date
          <input
            id={`${id}d`}
            type="date"
            required
            className={`mt-1 ${input}`}
            value={isoOf(day)}
            min={`${YEAR}-01-01`}
            max={`${YEAR}-12-31`}
            onChange={(e) =>
              e.target.value && onChange({ day: Math.min(365, Math.max(1, dayOf(e.target.value))) })
            }
          />
        </label>
        <label className="block text-[13px]" htmlFor={`${id}t`}>
          Time in India
          <input
            id={`${id}t`}
            type="time"
            required
            className={`mt-1 ${input}`}
            value={clock(minutes)}
            onChange={(e) => {
              const [h, m] = e.target.value.split(':').map(Number);
              if (Number.isFinite(h) && Number.isFinite(m)) onChange({ minutes: h * 60 + m });
            }}
          />
        </label>
      </div>
      <input
        type="range"
        min={300}
        max={1200}
        step={5}
        value={Math.min(1200, Math.max(300, minutes))}
        onChange={(e) => onChange({ minutes: Number(e.target.value) })}
        aria-label="Time of day"
        aria-valuetext={clock(minutes)}
        className="w-full"
      />
      <Segmented
        size="sm"
        label="Time of year"
        value={QUICK.find((q) => q.day === day)?.value ?? ''}
        options={QUICK}
        onChange={(v) => onChange({ day: QUICK.find((q) => q.value === v)!.day })}
      />
      <p className="text-[13px] text-muted" aria-live="polite">
        {sunWords(sun)}.{' '}
        {assumed
          ? `This site has no map location, so the sun is worked out for ${place}. Shadows will change once you place it.`
          : `Worked out for ${place}.`}
      </p>
    </div>
  );
}
