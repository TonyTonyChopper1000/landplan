// Files to download and links to share. Each says what it holds before anything leaves the project.
import { useMemo, useState } from 'react';
import { Button, cx, Notice, Toggle } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { unitsOf } from '@/engine/towers';
import { openHouse } from '@/features/studio/houses';
import { checkState } from '@/lib/checkState';
import { fmtInt } from '@/lib/format';
import { siteIsGeoreferenced } from '@/lib/geo';
import { shareUrl } from '@/lib/share';
import { link } from '@/router';
import { copyText } from '@/state/actions';
import { useDerived } from '@/state/derived';
import { useProject } from '@/state/project';
import { activeHouses, useScenarios } from '@/state/scenarios';
import { useUi } from '@/state/ui';
import { useWorkspace } from '@/state/workspace';
import { exportUnits, makeExport, type ExportKind } from './exports';
import { drawingSheet } from './planSvg';

type Item = { id: string; name: string; body: string; make: () => Promise<string | void> };
type Status = { state: 'busy' | 'done' | 'failed'; text?: string };

export function ExportDrawer() {
  const layout = useDerived((s) => s.layout);
  const tally = useDerived((s) => s.tally);
  const params = useProject((s) => s.params);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const preview = useMemo(
    () => (layout ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drawingSheet(layout))}` : null),
    [layout],
  );
  if (!layout)
    return (
      <p className="p-4 text-[15px] text-muted">
        There is no layout to export. Check the site settings first.
      </p>
    );

  const located = siteIsGeoreferenced(params.site);
  const apt = params.site.projectType === 'apartments';
  const f = (kind: ExportKind, name: string, body: string): Item => ({
    id: kind,
    name,
    body,
    make: () => makeExport(kind, layout),
  });
  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Documents',
      items: [
        f('pdf', 'PDF report', 'A3 plan sheet to scale, then areas, checks, costs and the plot schedule.'),
      ],
    },
    {
      title: 'Drawings',
      items: [
        f('svg', 'SVG plan', 'Vector drawing, 1 unit is 1 metre.'),
        f('dxf', 'DXF plan', 'For CAD. Separate layers, in metres.'),
        f(
          'geojson',
          'GeoJSON',
          located
            ? 'For GIS. Longitude and latitude (WGS 84) at your site.'
            : 'For GIS. This site has no map location, so it will land in central Hyderabad.',
        ),
      ],
    },
    {
      title: 'Tables',
      items: apt
        ? [
            {
              id: 'units-xlsx',
              name: 'Flats, Excel',
              body: `All ${fmtInt(unitsOf(layout).length)} flats, with area, status and price in ₹.`,
              make: () => exportUnits(layout, 'xlsx'),
            },
            {
              id: 'units-csv',
              name: 'Flats, CSV',
              body: 'The same rows as plain text.',
              make: () => exportUnits(layout, 'csv'),
            },
            f('xlsx', 'Areas, Excel', 'Tower sites and the area statement.'),
          ]
        : [
            f(
              'xlsx',
              'Schedule, Excel',
              'Plot schedule and area statement. Areas in m² and sq yd, prices in ₹.',
            ),
            f('csv', 'Schedule, CSV', 'The plot schedule as plain text.'),
          ],
    },
  ];
  const run = async (i: Item) => {
    setStatus((s) => ({ ...s, [i.id]: { state: 'busy' } }));
    try {
      const name = await i.make();
      setStatus((s) => ({
        ...s,
        [i.id]: { state: 'done', text: name ? `Downloaded ${name}` : 'Downloaded' },
      }));
    } catch (e) {
      setStatus((s) => ({
        ...s,
        [i.id]: {
          state: 'failed',
          text: `Nothing was downloaded. ${e instanceof Error ? e.message : 'The file could not be made.'}`,
        },
      }));
    }
  };
  const st = checkState(tally);
  return (
    <div className="space-y-7 p-4">
      <figure>
        <img
          src={preview!}
          alt="Preview of the A3 plan sheet"
          className="w-full rounded border border-line bg-white"
        />
        <figcaption className="mt-2 text-[13px] text-muted">
          The A3 sheet in the PDF. Yield study only, not a submission drawing.
        </figcaption>
      </figure>
      {st.key !== 'pass' && (
        <Notice
          tone={st.key === 'fail' ? 'fail' : st.key === 'conflict' ? 'warn' : 'info'}
          action={
            <Button size="sm" onClick={() => useUi.setState({ tab: 'feasibility', drawer: 'none' })}>
              Review
            </Button>
          }
        >
          {st.label}. The report says so too.
        </Notice>
      )}
      {groups.map((g) => (
        <section key={g.title}>
          <h3 className="mb-1 text-[15px] font-semibold">{g.title}</h3>
          <ul>
            {g.items.map((i) => {
              const s = status[i.id];
              return (
                <li key={i.id} className="flex items-start gap-3 border-t border-line py-3">
                  <span className="min-w-0 flex-1 text-[14px]">
                    <span className="font-medium">{i.name}</span>
                    <span className="block text-[13px] text-muted">{i.body}</span>
                    <span
                      role="status"
                      className={cx(
                        'block text-[13px] break-words',
                        s?.state === 'failed' ? 'text-fail-ink' : 'text-pass-ink',
                      )}
                    >
                      {s?.text}
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    busy={s?.state === 'busy'}
                    onClick={() => void run(i)}
                    aria-label={`${s?.state === 'failed' ? 'Try again: ' : 'Download '}${i.name}`}
                  >
                    {s?.state === 'busy' ? 'Making' : s?.state === 'failed' ? 'Try again' : 'Download'}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <Links />
    </div>
  );
}

function LinkRow({ title, body, url, done }: { title: string; body: string; url: string; done: string }) {
  return (
    <div className="border-t border-line py-3">
      <div className="flex items-start gap-3">
        <span className="min-w-0 flex-1 text-[14px]">
          <span className="font-medium">{title}</span>
          <span className="block text-[13px] text-muted">{body}</span>
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void copyText(url, done)}
          aria-label={`Copy ${title.toLowerCase()}`}
        >
          <Icon name="copy" size={16} /> Copy
        </Button>
      </div>
      <input
        readOnly
        value={url}
        aria-label={title}
        onFocus={(e) => e.target.select()}
        className="code ctl mt-2 h-8 w-full rounded border border-line bg-sunken px-2 text-[12px] text-muted"
      />
    </div>
  );
}

/** Buyer links show the saved project. Layout links carry the settings themselves. */
function Links() {
  const meta = useWorkspace((s) => s.meta);
  const backend = useWorkspace((s) => s.backend);
  const saving = useWorkspace((s) => s.saving);
  const params = useProject((s) => s.params);
  const selected = useUi((s) => s.selected);
  const houses = useScenarios(activeHouses);
  const put = useScenarios((s) => s.putHouse);
  const planned = houses.filter((h) => h.plan);
  const open = planned.filter((h) => h.shared && !h.review);
  const online = !!meta && backend === 'cloud';
  const base = meta ? `${window.location.origin}/view/${meta.id}` : '';
  return (
    <section>
      <h3 className="mb-1 text-[15px] font-semibold">Links</h3>
      {online ? (
        <>
          <LinkRow
            title="Buyer link"
            body={`Read only. Shows the plan, 3D, plot sizes, status and prices${saving === 'error' ? ', as last saved' : ''}. Never costs, margins or notes.`}
            url={base}
            done="Buyer link copied"
          />
          {selected.length === 1 && (
            <LinkRow
              title={`Link to plot ${selected[0]}`}
              body="The buyer page, opened at this plot."
              url={`${base}?plot=${selected[0]}`}
              done={`Link to plot ${selected[0]} copied`}
            />
          )}
          <div className="border-t border-line py-3">
            <h4 className="text-[14px] font-medium">Houses in the buyer link</h4>
            <p className="text-[13px] text-muted">
              {!planned.length
                ? 'No houses have been designed here.'
                : open.length
                  ? `Anyone with the link can see inside ${open.length === 1 ? open[0].name : `${open.length} houses`}: rooms, sizes and 3D.`
                  : 'All private. Buyers see the plots without rooms, sizes or interiors.'}
            </p>
            {planned.map((h) => (
              <div key={h.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Toggle
                    label={h.name}
                    hint={
                      h.review
                        ? 'Needs review, so it cannot be shared'
                        : `${h.plan!.floors.length} ${h.plan!.floors.length === 1 ? 'floor' : 'floors'}${h.link ? `, plot ${h.link.plotNo}` : ''}`
                    }
                    disabled={!!h.review}
                    checked={h.shared && !h.review}
                    onChange={(shared) => put({ ...h, shared })}
                  />
                </div>
                <Button size="sm" onClick={() => openHouse(h.id)} aria-label={`Open ${h.name}`}>
                  Open
                </Button>
              </div>
            ))}
            <a
              {...link(`/view/${meta.id}`)}
              className="ctl mt-1 inline-flex items-center gap-1.5 text-[14px] font-medium text-action-ink hover:underline"
            >
              <Icon name="eye" size={16} /> See the buyer page
            </a>
          </div>
        </>
      ) : (
        <p className="border-t border-line py-3 text-[14px] text-muted">
          {meta
            ? 'This project is saved on this device only, so there is no page a buyer could open. Buyer links work once projects are saved online.'
            : 'Save this layout as a project to get a read-only link for buyers.'}
        </p>
      )}
      <LinkRow
        title="Layout link"
        body="Opens an editable copy in Studio for whoever has it. It holds your land settings, costs, plot status and prices, but no houses."
        url={shareUrl(params)}
        done="Layout link copied"
      />
    </section>
  );
}
