import { apartmentKpis } from '@/engine/towers';
import { lazy, Suspense, useState } from 'react';
import { siteIsGeoreferenced } from '@/lib/geo';
import { Button, Notice } from '@/components/ui/controls';
import { Icon } from '@/components/ui/Icon';
import { useCad } from '@/features/cad/store';
import { CanvasSummary } from '@/features/shell/BottomDock';
import { useMobile, useWide } from '@/lib/useMedia';
import { useDerived } from '@/state/derived';
import { useUi } from '@/state/ui';
import { NoPlots } from './EmptyState';
import { InspectorPanel } from './Inspector';
import { PlanCanvas } from './PlanCanvas';

const MapTrace = lazy(() => import('./MapTrace'));
const SatellitePlan = lazy(() => import('./SatellitePlan'));

export function StudioView() {
  const { layout, error, params } = useDerived();
  const mapTrace = useUi((s) => s.mapTrace);
  const focus = useUi((s) => s.focus);
  const wide = useWide();
  const mobile = useMobile();
  const [sat, setSat] = useState(false);
  const cadOn = useCad((s) => s.on);
  const geo = !!params && siteIsGeoreferenced(params.site);
  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="relative min-h-0 flex-1">
          {layout ? <PlanCanvas layout={layout} /> : <div className="drawing-ground h-full" />}
          {layout && params && layout.plots.length === 0 && !apartmentKpis(layout)?.list.length && (
            <NoPlots params={params} />
          )}
          {error && (
            <div className="absolute inset-x-4 top-16 mx-auto max-w-lg">
              <Notice tone="fail">
                <strong>This layout could not be drawn.</strong> {error} Undo the last change or check the
                site boundary for crossing edges.
              </Notice>
            </div>
          )}
          {layout && sat && geo && (
            <Suspense fallback={<div className="skeleton absolute inset-0" />}>
              <SatellitePlan layout={layout} />
            </Suspense>
          )}
          {layout && (
            <div
              className="absolute top-3 left-3 z-20 flex gap-1 rounded bg-surface p-1 shadow-[var(--shadow-pop)]"
              role="group"
              aria-label="Drawing layers"
            >
              <Button
                size="sm"
                aria-pressed={sat && geo}
                reason={
                  geo ? null : 'This site has no location yet. Trace it on the map or import a KML file.'
                }
                onClick={() => setSat((v) => !v)}
              >
                Satellite
              </Button>
              {!mobile && (
                <Button
                  size="sm"
                  aria-pressed={cadOn}
                  title="Draw lines, text and dimensions over the layout"
                  onClick={() => {
                    useCad.setState({ on: !cadOn, selected: [] });
                    if (!cadOn) useUi.setState({ tool: 'select', selected: [], hover: null });
                  }}
                >
                  CAD tools
                </Button>
              )}
              {focus && (
                <Button size="sm" onClick={() => useUi.setState({ focus: false })}>
                  <Icon name="close" size={15} /> Leave focus
                </Button>
              )}
            </div>
          )}
          {mapTrace && (
            <Suspense fallback={<div className="skeleton absolute inset-0" />}>
              <MapTrace />
            </Suspense>
          )}
        </div>
        {!focus && <CanvasSummary />}
      </div>
      {wide && <InspectorPanel />}
    </div>
  );
}
