import { VastuSources } from '@/features/feasibility/VastuList';
import { SourceList } from '@/features/regulations/SourceList';
import { SHORTCUTS, viewsFor } from '@/features/shell/nav';
import { keyLabel } from '@/lib/keys';
import { RULES } from '@/rules/regulations';
import { A, Fig, Kbd, Note, T, type DocSection } from './parts';

const CHECK = 'Check and decide';
const SHARE = 'Share';
const REF = 'Reference';

export const SECTIONS_2: DocSection[] = [
  {
    id: 'feasibility',
    group: CHECK,
    title: 'Feasibility',
    body: (
      <>
        <p>
          Problems come first. Each check shows what was measured, what the rule needs and which rule that is.
          Where a fix is offered you see its effect before you apply it, and you can undo it.
        </p>
        <T
          head={['State', 'Meaning']}
          rows={[
            ['Passes', 'The layout meets the rule on file.'],
            ['Fails', 'It does not. Show on plan points to the plots or roads involved.'],
            [
              'Needs action',
              'Allowed, but something must be done, such as getting a no-objection certificate.',
            ],
            ['Conflict', 'Two sources give different values. Choose one in Regulations.'],
            ['Not checked', 'There is no rule on file for this. It has neither passed nor failed.'],
            ['Overridden', 'You replaced the value and gave a reason.'],
          ]}
        />
        <p>
          A project with no failures can still have conflicts or unchecked items. The app says so everywhere
          it shows a result, and never calls that a clear project.
        </p>
        <Fig src="feasibility" alt="Feasibility checks with failures first" />
      </>
    ),
  },
  {
    id: 'vastu',
    group: CHECK,
    title: 'Vastu',
    body: (
      <>
        <p>
          Many buyers in Telangana ask about Vastu. It is custom, not law, so the app reports it on its own
          and it never changes the pass or fail count.
        </p>
        <T
          head={['On the site', 'What the app does']}
          rows={[
            [
              'Parks',
              'Start at the north-east. The south-west is used only when no other block is left. Strips below the smallest legal park size are also left until last, and the report says so.',
            ],
            ['Utilities', 'Take the end of a park furthest from the north-east.'],
            ['Clubhouse', 'Goes to the north-west or west.'],
            ['Lakes and tanks', 'Reported when one you marked lies in the south-west.'],
            ['Plot shape', 'Lists plots whose north-east corner is cut.'],
            [
              'Road ends',
              'Lists plots that face the end of a road from the south or west, known as veedhi potu.',
            ],
            ['Centre', 'Reported when the centre of the site falls in a plot.'],
          ]}
        />
        <p>
          New projects have this on. Turn it off in the Plan step, or change Where parks go under Open space
          at any time. Projects you already saved keep their layout until you choose Place parks by Vastu in
          Feasibility.
        </p>
        <p>
          In a house, the planner prefers a kitchen in the south-east, a puja room in the north-east, the main
          bedroom in the south-west, and no bathroom or stairs in the north-east. Each plan lists what it
          meets. A preference never removes a room you need or reduces a setback.
        </p>
        <p>
          Consultants differ on some points, such as where a septic tank or clubhouse goes.{' '}
          <A to="/docs/sources">See the sources.</A>
        </p>
      </>
    ),
  },
  {
    id: 'regulations',
    group: CHECK,
    title: 'Regulations',
    body: (
      <>
        <p>
          The library holds {RULES.length} rules, each with its reference, a link to the source, the kind of
          source it is and the date it was last looked at. Rules for the layout are kept apart from rules for
          buildings.
        </p>
        <ul>
          <li>
            Where sources disagree, the values are shown side by side. Choose the one your authority applies
            and add a note.
          </li>
          <li>
            You can replace any value for one project. Give a reason, and every check that uses it is marked
            as overridden.
          </li>
        </ul>
        <Fig src="regulations" alt="Two sources for one rule, side by side" />
      </>
    ),
  },
  {
    id: 'sources',
    group: CHECK,
    title: 'Where the rules come from',
    body: (
      <>
        <p>
          These are the documents the rule library cites for HMDA, DTCP and other authorities, taken from the
          library itself. Copies and secondary pages are useful for finding an order, but the authority’s own
          text decides.
        </p>
        <Note tone="warn">
          <p>
            The app does not watch these pages for changes. Read the current order before you rely on a value.
          </p>
        </Note>
        <SourceList />
        <VastuSources />
      </>
    ),
  },
  {
    id: 'financials',
    group: CHECK,
    title: 'Financials',
    body: (
      <>
        <p>
          See revenue, costs, profit, cash flow by month and which assumption matters most. Every chart has a
          table of the same numbers.
        </p>
        <T
          head={['Figure', 'What it counts']}
          rows={[
            ['Schedule value', 'Every plot at today’s price'],
            ['Sellable now', 'The same, without mortgaged plots'],
            ['Projected revenue', 'Sales over time, with your sales pace and yearly price rise'],
          ]}
        />
        <Note>
          <p>
            IRR needs at least one month where more goes out than comes in. If it is missing, the page says
            why. Adding a land cost usually settles it.
          </p>
        </Note>
        <Fig src="financials" alt="Cash flow and sensitivity" />
      </>
    ),
  },
  {
    id: 'schedule',
    group: CHECK,
    title: 'Schedule',
    body: (
      <>
        <p>
          Every plot or flat in one table. Search by number, filter, sort, group and change prices. Choose
          Locate to see a plot on the plan. Coming back returns you to the same row and filters.
        </p>
        <Fig src="schedule" alt="Plot schedule with filters" />
      </>
    ),
  },
  {
    id: 'compare',
    group: CHECK,
    title: 'Scenarios and comparison',
    body: (
      <>
        <p>
          A project can hold several versions of the plan. Open the scenario menu beside the project name to
          copy, rename, switch or delete one. A copied scenario gets its own copy of any houses.
        </p>
        <p>Compare needs two scenarios. It draws both at the same scale and lists what differs.</p>
        <Fig src="compare" alt="Two scenarios compared" />
      </>
    ),
  },
  {
    id: '3d',
    group: CHECK,
    title: '3D massing and sunlight',
    body: (
      <>
        <p>
          Massing shows building bulk with real sun positions for a date and time you choose. Plain blocks are
          assumed buildings, from the floors and setbacks in Buildings. Houses you have designed stand on
          their own plots with their real walls and openings.
        </p>
        <p>If the site has no location, the sun is worked out for Hyderabad and the view says so.</p>
        <Fig src="3d" alt="Massing with shadows" />
      </>
    ),
  },
  {
    id: 'render',
    group: CHECK,
    title: 'Render',
    body: (
      <>
        <p>
          In 3D, switch to <b>Render</b> for a detailed scene. You can cancel while it builds. If you change
          the layout afterwards, you are told the scene is out of date.
        </p>
        <p>
          Four cameras: Aerial, Arrival, Plan and Walk. In Walk, use the arrow or WASD keys, or the pad on a
          phone. Find a plot by number, filter plots, choose what is shown, and save a still, a short film or
          a PDF brochure.
        </p>
        <p>Trees, neighbours, materials and buildings without a house plan are illustrative.</p>
        <Fig src="render" alt="Rendered site from the air" />
      </>
    ),
  },
  {
    id: 'export',
    group: SHARE,
    title: 'Exports',
    body: (
      <>
        <T
          head={['File', 'Contents']}
          rows={[
            [
              'PDF report',
              'A3 plan sheet with scale, north, revision and areas, then checks, costs and the schedule',
            ],
            ['SVG plan', 'Vector drawing, 1 unit is 1 metre'],
            ['DXF plan', 'Separate layers in metres, with anything you drew with the CAD tools'],
            ['Excel and CSV', 'Plot or flat schedule. The Excel file adds the area statement'],
            ['GeoJSON', 'Longitude and latitude. Only meaningful once the site has a real location'],
          ]}
        />
        <Fig src="export" alt="Export and share panel" />
      </>
    ),
  },
  {
    id: 'sharing',
    group: SHARE,
    title: 'Links and what others see',
    body: (
      <>
        <T
          head={['Link', 'Who it is for', 'What it shows']}
          rows={[
            [
              'Buyer link',
              'Anyone you send it to',
              'Read only: plan, 3D, plot sizes, status and prices. Never costs, margins or notes',
            ],
            ['Plot link', 'Someone interested in one plot', 'The buyer page, opened at that plot'],
            [
              'Layout link',
              'A colleague',
              'An editable copy in Studio with your land settings, costs and prices, but no houses',
            ],
          ]}
        />
        <p>
          <b>House interiors stay private</b> until you include a house yourself. Export and share lists each
          house with a switch, and says what buyers will see. Buyer links need the project to be saved online.
        </p>
        <Note tone="warn">
          <p>Links are not password protected. Anyone who has one can open it.</p>
        </Note>
      </>
    ),
  },
  {
    id: 'saving',
    group: SHARE,
    title: 'Saving and undo',
    body: (
      <>
        <p>
          Changes save by themselves about a second after you make them. The state is shown beside the project
          name. The sample and the scratch studio stay in this browser until you save them as a project.
        </p>
        <p>
          <Kbd>{keyLabel('mod+z')}</Kbd> undoes and <Kbd>{keyLabel('mod+shift+z')}</Kbd> redoes. The plan and
          each house keep separate histories.
        </p>
      </>
    ),
  },
  {
    id: 'assistant',
    group: REF,
    title: 'Assistant',
    body: (
      <p>
        The assistant is a preview, not a live AI. It puts answers together on your device from the check
        results and the rule library. When it suggests a change, you see what it does before you apply it.
      </p>
    ),
  },
  {
    id: 'shortcuts',
    group: REF,
    title: 'Keyboard shortcuts',
    body: (
      <>
        <T
          head={['Keys', 'What they do']}
          rows={SHORTCUTS.map((s) => [<Kbd key={s.keys}>{keyLabel(s.keys)}</Kbd>, s.does])}
        />
        <p>
          Number keys follow the order of the views. In a saved project that is{' '}
          {viewsFor(true)
            .map((v) => v.label)
            .join(', ')}
          . The sample and scratch studio have no Overview, so 1 opens {viewsFor(false)[0].label}. Shortcuts
          pause while you type.
        </p>
      </>
    ),
  },
  {
    id: 'glossary',
    group: REF,
    title: 'Words used here',
    body: (
      <T
        head={['Word', 'Meaning']}
        rows={[
          ['Gunta', '1/40 of an acre, 121 sq yd or 101.17 m²'],
          ['Splay', 'The corner cut off a plot at a junction so drivers can see'],
          ['Full tank level (FTL)', 'The edge of a lake when full. Its buffer is measured from here'],
          ['Nala', 'A stream or storm-water channel'],
          [
            'Land lost to road widening',
            'The strip of your land needed to bring the approach road to its master plan width',
          ],
          [
            'Mortgaged plots',
            'Plots pledged to the authority until the development works are finished. They cannot be sold until released',
          ],
          ['Saleable share', 'Land in plots as a share of all the land'],
          ['Setback', 'The clear distance between a building and the edge of its plot'],
          ['Built-up area', 'Floor area including walls. Carpet area leaves the walls out'],
          ['FSI', 'Total floor area divided by the land area'],
          ['BHK', 'Bedrooms, hall and kitchen. 3 BHK has three bedrooms'],
        ]}
      />
    ),
  },
  {
    id: 'faq',
    group: REF,
    title: 'Limits and troubleshooting',
    body: (
      <>
        <h3>Can I submit these drawings?</h3>
        <p>
          No. Use them to test an idea. A licensed professional has to prepare and sign submission drawings,
          and a structural engineer has to design the building.
        </p>
        <h3>Which places are covered?</h3>
        <p>
          The rules on file are for Telangana, with a partial set for Andhra Pradesh that still needs
          checking. Choose Custom elsewhere and enter your own values.{' '}
          <A to="/docs/sources">See the sources.</A>
        </p>
        <h3>No plots appear</h3>
        <p>
          The land may be too small or narrow for a block. The plan suggests changes such as shorter blocks or
          shallower plots. Each one can be undone.
        </p>
        <h3>No house plan fits</h3>
        <p>
          The message names the requirement that does not fit and offers a change, such as another floor.
          Rooms marked as preferred are the first place to give way, and only if you say so.
        </p>
        <h3>The save failed</h3>
        <p>Keep the page open and press Retry. Your changes are still there.</p>
        <h3>The satellite map is blank</h3>
        <p>
          The picture service is offline or blocked on your network. The layout still draws to scale. Import a
          boundary file or enter the survey instead of tracing.
        </p>
        <h3>The 3D view does not open</h3>
        <p>
          Your browser needs WebGL. Without it, the plan, house drawings, schedule and exports still work.
        </p>
        <h3>Is there an API?</h3>
        <p>
          Yes.{' '}
          <a href="/v1/docs" className="text-action-ink underline underline-offset-3">
            API docs
          </a>{' '}
          describe it and let you try requests.
        </p>
      </>
    ),
  },
];
