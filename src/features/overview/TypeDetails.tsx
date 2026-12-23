import type { Layout, Params } from '@/engine/types';
import { DIRS } from '@/engine/types';
import { ACRE, FT, GUNTA, SQYD } from '@/engine/geometry';
import { footprint } from '@/engine/massing';
import { plotPrice, type Finance } from '@/engine/finance';
import { plotRanges } from '@/engine/mortgage';
import { line } from '@/engine/areas';
import { placeTowers, towerStats } from '@/engine/towers';
import { BarList, Facts } from '@/components/ui/page';
import { crore, facingName, fmtInt, lakh } from '@/lib/format';
import type { ProjectType } from '@/features/projects/types';

function Pair({ children }: { children: React.ReactNode }) {
  return <div className="mt-8 grid gap-x-12 gap-y-8 md:grid-cols-2">{children}</div>;
}
function Sub({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 text-[15px] font-semibold">{title}</h3>
      {children}
    </div>
  );
}
const sizeRows = (plots: Layout['plots']) =>
  [...new Set(plots.map((p) => p.sizeSqYd))]
    .sort((a, b) => a - b)
    .map((s) => ({ label: `${s} sq yd`, n: plots.filter((p) => p.sizeSqYd === s).length }));

function PlotsDetails({ layout, params, fin }: { layout: Layout; params: Params; fin: Finance }) {
  const prices = layout.plots.map((p) => plotPrice(p, params));
  const mort = layout.plots.filter((p) => p.mortgaged).map((p) => p.no);
  return (
    <>
      <Facts
        items={[
          {
            label: 'Sellable now',
            value: crore(fin.sellableNow),
            note: `${layout.plots.length - mort.length} plots not mortgaged`,
          },
          {
            label: 'Mortgaged plots',
            value: crore(fin.mortgagedValue),
            note: `${mort.length} plots, released after ${params.money.releaseMonths} months`,
          },
          prices.length > 0 && {
            label: 'Price range',
            value: `${lakh(Math.min(...prices))} to ${lakh(Math.max(...prices))}`,
            note: `Average ${lakh(prices.reduce((s, x) => s + x, 0) / prices.length)}`,
          },
          {
            label: 'Corner plots',
            value: layout.plots.filter((p) => p.corner).length,
            note: `Priced ${Math.round(params.money.corner * 100)}% higher`,
          },
        ]}
      />
      <Pair>
        <Sub title="Plots by size">
          <BarList label="Plots by size" rows={sizeRows(layout.plots)} />
        </Sub>
        <Sub title="Plots by facing">
          <BarList
            label="Plots by facing"
            rows={DIRS.map((d) => ({
              label: facingName(d),
              n: layout.plots.filter((p) => p.facing === d).length,
            })).filter((r) => r.n)}
          />
        </Sub>
      </Pair>
      {mort.length > 0 && (
        <p className="mt-6 text-[14px] text-muted">
          Mortgaged plot numbers: <span className="num text-ink">{plotRanges(mort)}</span>
        </p>
      )}
    </>
  );
}

function VillaDetails({ layout, params }: { layout: Layout; params: Params }) {
  const villas = layout.plots.filter((p) => !p.irregular);
  const storeys = params.built.floors + 1;
  const builtUp = villas.reduce((s, p) => {
    const f = footprint(p, params.built.setbacks);
    return s + f.w * f.d * storeys;
  }, 0);
  const sqft = (m2: number) => m2 / (FT * FT);
  const clubhouse = line(layout, 'social');
  const premium = layout.plots.filter((p) => p.corner || p.facing === 'E' || p.facing === 'NE').length;
  return (
    <>
      <Facts
        items={[
          {
            label: 'Villas',
            value: villas.length,
            note: `${layout.plots.length - villas.length} irregular plots have no villa`,
          },
          {
            label: 'Total built-up',
            value: `${fmtInt(sqft(builtUp))} sq ft`,
            note: `Ground + ${params.built.floors}, from the massing boxes`,
          },
          {
            label: 'Average villa',
            value: `${fmtInt(sqft(builtUp / Math.max(1, villas.length)))} sq ft`,
            note: `${storeys} floors of ${params.built.floorHeight} m`,
          },
          {
            label: 'Clubhouse land',
            value: clubhouse ? `${fmtInt(clubhouse)} m²` : 'None',
            note: clubhouse ? `${fmtInt(clubhouse / SQYD)} sq yd` : 'Set social infrastructure in Open space',
          },
        ]}
      />
      <Pair>
        <Sub title="Villa plots by size">
          <BarList label="Villa plots by size" rows={sizeRows(villas)} />
        </Sub>
        <Sub title="Corner, east and north-east plots">
          <p className="num text-[22px] font-semibold">{premium}</p>
          <p className="mt-1 text-[14px] text-muted">
            These are priced higher by the premiums you set in Rates and costs.
          </p>
        </Sub>
      </Pair>
    </>
  );
}

function FarmDetails({
  layout,
  params,
  fin,
  plantation,
}: {
  layout: Layout;
  params: Params;
  fin: Finance;
  plantation?: string;
}) {
  const gn = (m2: number) => m2 / GUNTA;
  const roads = layout.roadRuns.reduce((s, r) => s + r.length, 0);
  const green = line(layout, 'park') + line(layout, 'buffers');
  const bands = [
    { label: 'Under 15 gn', test: (g: number) => g < 15 },
    { label: '15 to 25 gn', test: (g: number) => g >= 15 && g < 25 },
    { label: '25 to 35 gn', test: (g: number) => g >= 25 && g < 35 },
    { label: '35 gn or more', test: (g: number) => g >= 35 },
  ];
  return (
    <>
      <Facts
        items={[
          {
            label: 'Farm plots',
            value: layout.plots.length,
            note: `Average ${gn(layout.plotted / Math.max(1, layout.plots.length)).toFixed(1)} guntas`,
          },
          {
            label: 'Price per acre',
            value: lakh(params.money.baseRate * (ACRE / SQYD)),
            note: `₹${fmtInt(params.money.baseRate)} per sq yd`,
          },
          {
            label: 'Farm roads',
            value: `${(roads / 1000).toFixed(2)} km`,
            note: `${layout.frontage} m and ${layout.spine} m wide`,
          },
          {
            label: 'Green cover',
            value: `${((green / layout.gross) * 100).toFixed(1)}%`,
            note: plantation || `${fmtInt(gn(green))} guntas`,
          },
        ]}
      />
      <Pair>
        <Sub title="Plots by size">
          <BarList
            label="Plots by size"
            color="var(--chart-2)"
            rows={bands.map((b) => ({
              label: b.label,
              n: layout.plots.filter((p) => b.test(gn(p.area))).length,
            }))}
          />
        </Sub>
        <Sub title="Land for sale">
          <p className="num text-[22px] font-semibold">{(layout.plotted / ACRE).toFixed(2)} acres</p>
          <p className="mt-1 text-[14px] text-muted">
            {fmtInt(gn(layout.plotted))} guntas. Sells out in {fin.salesMonths} months at{' '}
            {params.money.velocity} plots a month.
          </p>
        </Sub>
      </Pair>
    </>
  );
}

function ApartmentDetails({ layout, params }: { layout: Layout; params: Params }) {
  const spec = params.towers;
  const towers = placeTowers(layout, spec);
  const st = towerStats(layout, spec, towers);
  return (
    <>
      <Facts
        items={[
          { label: 'Towers', value: st.towers, note: `${st.floors} floors, ${st.heightM.toFixed(0)} m tall` },
          { label: 'Flats', value: fmtInt(st.units), note: `${st.unitsPerFloor} on each floor` },
          {
            label: 'Saleable area',
            value: `${fmtInt(st.saleableSqft)} sq ft`,
            note: `Carpet ${fmtInt(st.carpetSqft)} sq ft × ${spec.loading} loading`,
          },
          {
            label: 'FSI',
            value: st.fsi.toFixed(2),
            note: `Towers cover ${st.coveragePct.toFixed(1)}% of the site`,
          },
          {
            label: 'Construction',
            value: crore(st.buildCost),
            note: `₹${fmtInt(spec.buildCostPerSqft)} per sq ft`,
          },
          { label: 'Selling rate', value: `₹${fmtInt(spec.ratePerSqft)} per sq ft` },
          {
            label: 'Parking, estimated',
            value: fmtInt(st.parking),
            note: '1 car per 2 BHK, 2 for larger flats',
          },
          { label: 'Residents, estimated', value: fmtInt(st.population), note: '4.5 people per flat' },
        ]}
      />
      <Pair>
        <Sub title="Flats by type">
          <BarList
            label="Flats by type"
            rows={st.byType.map((t) => ({ label: t.name, n: t.units, text: fmtInt(t.units) }))}
          />
        </Sub>
        <Sub title="On each floor">
          <ul className="space-y-1 text-[14px]">
            {spec.mix.map((m, i) => (
              <li key={i} className="num">
                {m.perFloor} × {m.name}, {fmtInt(m.carpetSqft)} sq ft carpet
              </li>
            ))}
          </ul>
        </Sub>
      </Pair>
      <p className="mt-6 max-w-[70ch] text-[14px] text-muted">
        {towers.length
          ? `Towers ${towers.map((t) => t.name.replace('Tower ', '')).join(', ')} fit with a ${spec.setback} m setback and ${spec.gap} m between towers.`
          : 'No tower fits. Lower the setback or the gap between towers, or enlarge the site.'}{' '}
        Both distances are your inputs, so check them against the building rules for a {st.heightM.toFixed(0)}{' '}
        m tower.
      </p>
    </>
  );
}

export function TypeDetails({
  type,
  layout,
  params,
  fin,
  plantation,
}: {
  type: ProjectType;
  layout: Layout;
  params: Params;
  fin: Finance;
  plantation?: string;
}) {
  if (type === 'apartments') return <ApartmentDetails layout={layout} params={params} />;
  if (type === 'villas') return <VillaDetails layout={layout} params={params} />;
  if (type === 'farm')
    return <FarmDetails layout={layout} params={params} fin={fin} plantation={plantation} />;
  return <PlotsDetails layout={layout} params={params} fin={fin} />;
}
