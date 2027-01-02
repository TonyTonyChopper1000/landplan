import { DEV_TYPES, TYPE_INFO, defaultDetails } from '@/features/projects/types';
import { PROFILES } from '@/rules/profiles';
import { keyLabel } from '@/lib/keys';
import { A, Fig, Kbd, Note, Steps, T, type DocSection } from './parts';

const START = 'Get started';
const LAND = 'Plan the land';

export const SECTIONS_1: DocSection[] = [
  {
    id: 'introduction',
    group: START,
    title: 'What LandPlan Studio does',
    body: (
      <>
        <p>
          Describe a piece of land and LandPlan Studio lays out roads, plots, parks and utilities on it. It
          measures the areas, checks the layout against the rules it has on file, and works out costs and
          sales. Pick a plot and you can go on to design the house that stands on it, then walk through that
          house in 3D.
        </p>
        <p>
          You can stop at either half. A developer can finish a layout without opening the house planner. A
          homeowner can plan one house without creating a development.
        </p>
        <Note tone="warn">
          <p>
            <b>Layouts are yield studies and house plans are concept drawings.</b> They are not submission or
            construction drawings. Rules change by government order, so check the current text and have a
            qualified professional review every plan.
          </p>
        </Note>
      </>
    ),
  },
  {
    id: 'quick-start',
    group: START,
    title: 'Your first layout',
    body: (
      <>
        <Steps>
          <li>
            Open <A to="/projects/new">New project</A> and choose what you are planning.
          </li>
          <li>
            Enter the land area and the approach road. Draw, trace or import the boundary if you have it, or
            start with a standard shape.
          </li>
          <li>Set the plan, your rates and costs. Every assumption already has a value you can change.</li>
          <li>
            Check the summary and press <b>Save and generate</b>. The project is saved and opens on its
            Overview.
          </li>
          <li>
            Open <b>Plan</b> to adjust it, or read <b>Feasibility</b> to see what needs work.
          </li>
        </Steps>
        <p>
          To try it without saving anything, <A to="/studio?sample=1">open the sample</A>.
        </p>
        <Fig src="wizard-type" alt="Choosing what to plan in a new project" />
      </>
    ),
  },
  {
    id: 'project-types',
    group: START,
    title: 'Project types',
    body: (
      <>
        <T
          head={['Type', 'What it is', 'Starts with']}
          rows={DEV_TYPES.map((k) => {
            const d = defaultDetails(k);
            return [
              TYPE_INFO[k].title,
              TYPE_INFO[k].blurb,
              `${d.acres} acres, ${d.approachExisting} m approach road${k === 'apartments' ? `, ${d.towers!.floors} floors` : ''}`,
            ];
          })}
        />
        <p>
          <b>Apartments</b> replace the plot settings with towers: floors, flat types and how many of each go
          on a floor, carpet area, setbacks and gaps. The schedule then lists flats, and Financials includes
          building cost.
        </p>
        <p>
          <b>A single house</b> is its own kind of project. See <A to="/docs/house">Design a house</A>.
        </p>
      </>
    ),
  },
  {
    id: 'create-project',
    group: START,
    title: 'Creating a project',
    body: (
      <>
        <p>
          Four steps: Type, Site, Plan and Generate. Going back keeps what you entered, and nothing is saved
          until the last step.
        </p>
        <T
          head={['Setting', 'What to enter']}
          rows={[
            ['Land area', 'Acres and guntas from the title. One gunta is 121 sq yd.'],
            [
              'Boundary',
              'A standard shape, corners traced on a map, or a GeoJSON, KML or DXF file. If the drawn area and the title differ by more than 2%, you get a warning.',
            ],
            [
              'Approach road',
              'Its width today and its master plan width. If it must widen, the strip is taken off your land.',
            ],
            [
              'Authority',
              `${Object.values(PROFILES)
                .map((p) => p.label)
                .join(', ')}. This decides which rules are checked.`,
            ],
            [
              'Rates and costs',
              'Prices per sq yd (per acre for farms, per sq ft for flats), development cost and land cost. Enter 0 for land you already own.',
            ],
            [
              'Layout permission (LP) number',
              'Optional. Add it only once the authority has issued it. It is printed on exports.',
            ],
          ]}
        />
        <p>
          <b>Save and generate</b> tries many road angles and block sizes and keeps the one that plots the
          most land. You can cancel while it runs. If saving fails, your entries stay on the page and you can
          try again.
        </p>
        <Fig src="wizard-site" alt="Site step with land area, roads and a live sketch" />
      </>
    ),
  },
  {
    id: 'projects',
    group: START,
    title: 'Your projects',
    body: (
      <>
        <p>
          <A to="/projects">Projects</A> puts the latest one first, with search, filters and sorting for the
          rest. The menu on each project renames or deletes it. Deleting asks first and cannot be undone.
        </p>
        <T
          head={['Save state', 'Meaning']}
          rows={[
            [
              'Saved online',
              'Stored in the project database. You can open it from another browser, and buyer links work.',
            ],
            ['Saved on this device', 'Stored in this browser only. Clearing the browser’s data removes it.'],
            [
              'Save failed',
              'The last change was not stored. Your work is still on the page. Press Retry before you leave.',
            ],
          ]}
        />
        <Fig src="projects" alt="Projects list with plan thumbnails" />
      </>
    ),
  },
  {
    id: 'overview',
    group: LAND,
    title: 'Overview',
    body: (
      <>
        <p>
          A project opens here. The drawing takes you to the plan. Beside it are the checks that need
          attention and what to do next, followed by land use, money and the facts for that project type.
        </p>
        <Fig src="overview" alt="Overview of a plotted project" />
      </>
    ),
  },
  {
    id: 'studio',
    group: LAND,
    title: 'Drawing and editing the plan',
    body: (
      <>
        <p>
          Settings are on the left and the drawing is in the middle. Select a plot and its details open on the
          right. Press <Kbd>F</Kbd> to hide everything but the drawing. On a phone, Settings, Inspect and
          Export sit in the bar at the bottom.
        </p>
        <Fig src="studio" alt="The plan with a plot selected" />
        <h3>Move around</h3>
        <ul>
          <li>Scroll or pinch to zoom, drag to pan, and use the fit button to see everything.</li>
          <li>Click or tap a plot to select it. Set its status or price in the panel that opens.</li>
          <li>
            To select several, hold <Kbd>Shift</Kbd> and drag around them, or press <Kbd>L</Kbd>.
          </li>
          <li>
            <Kbd>[</Kbd> and <Kbd>]</Kbd> turn the road grid by 5°.
          </li>
        </ul>
        <h3>Settings</h3>
        <p>
          Type a word into “Find a setting” to jump to it. Dragging a slider and typing a number do the same
          thing, and either is one undo step.
        </p>
        <T
          head={['Group', 'What it holds']}
          rows={[
            [
              'Site',
              'Boundary, area, north, authority, layout method, approach road, title record, survey numbers and revision',
            ],
            [
              'Constraints',
              'Lakes, nalas, high-tension lines, railways and monuments, and whether their buffers count as open space',
            ],
            [
              'Plot sizes',
              'Depth, block length, sizes and shares, smallest area and width, how rows are filled, numbering',
            ],
            [
              'Roads',
              'Road along the front, main road, road along the boundary, corner splays, wider long roads',
            ],
            [
              'Open space',
              'Total set aside, split between parks, utilities and social use, and where parks go',
            ],
            ['Buildings', 'Floors, floor height and setbacks for the 3D view'],
            [
              'Rates and costs',
              'Prices, costs, mortgage, sales pace, price rise, discount rate, facing and corner adjustments',
            ],
          ]}
        />
        <h3>Layout method</h3>
        <p>
          <b>Follows rules</b> applies the minimum plot width, corner splays, wider roads on long runs and
          mixed depths while it places plots. <b>Basic</b> is the original method. It repeats older studies
          exactly but ignores those four. The checks run either way.
        </p>
        <h3>Set the exact boundary</h3>
        <ul>
          <li>
            <b>Draw:</b> drag corners on the plan, click the middle of an edge to add one, and Alt-click a
            corner to remove it.
          </li>
          <li>
            <b>Trace on map:</b> click each corner on the satellite picture. This also gives the site its real
            location.
          </li>
          <li>
            <b>Survey:</b> enter each side’s bearing and length. You are told how closely the sides meet.
          </li>
          <li>
            <b>File:</b> choose a GeoJSON, KML or DXF. The first closed shape is used.
          </li>
        </ul>
        <h3>CAD tools</h3>
        <p>
          Turn on <b>CAD tools</b> to draw lines, shapes, text and dimensions over the plan on their own
          layers. The plan turns dark while you draw, and the line at the bottom says what each tool needs
          next. You can type commands and exact distances. Your drawing is included in the DXF. It does not
          change the generated layout.
        </p>
      </>
    ),
  },
  {
    id: 'constraints',
    group: LAND,
    title: 'Lakes, nalas and other constraints',
    body: (
      <>
        <Steps>
          <li>Open Constraints and choose what to draw.</li>
          <li>
            Click along it on the plan. Press <Kbd>Enter</Kbd>, double-click or use Done to finish.{' '}
            <Kbd>Esc</Kbd> cancels.
          </li>
          <li>Fill in the details the rule depends on, such as the area of the whole lake.</li>
        </Steps>
        <T
          head={['Constraint', 'What is kept clear']}
          rows={[
            ['Lake of 10 hectares or more', '30 m from the full tank level'],
            ['Lake under 10 hectares', '9 m from the full tank level'],
            ['Nala wider than 10 m', '9 m from the edge'],
            ['Nala up to 10 m wide', '2 m from the edge'],
            ['High-tension line', 'Tower base width plus 3 m'],
            ['Railway', '30 m from the boundary'],
            [
              'Protected monument',
              'No plots within 100 m. From 100 to 200 m, National Monuments Authority permission is flagged',
            ],
          ]}
        />
        <p>
          These are the values on file for Telangana. <A to="/docs/sources">See where they come from.</A>
        </p>
        <Fig src="studio-lake" alt="A lake drawn on the plan with its buffer hatched" />
      </>
    ),
  },
  {
    id: 'optimizer',
    group: LAND,
    title: 'Optimizer',
    body: (
      <>
        <p>
          <b>Optimize</b> (<Kbd>O</Kbd>) tries other road angles, block lengths and starting points with your
          settings unchanged. It shows the layout that plots the most land and the one with the fewest failing
          checks, next to what you have now.
        </p>
        <p>
          Select any result to see it on the plan. Keep it, or go back to where you started. You can stop the
          search at any time and still use what it found.
        </p>
        <Fig src="optimizer" alt="Optimizer comparing results with the current layout" />
      </>
    ),
  },
  {
    id: 'house',
    group: 'Design a house',
    title: 'Design a house',
    body: (
      <>
        <p>
          Start from a plot or from nothing. On the plan, select a regular residential or villa plot and
          choose <b>Design house on this plot</b>. For your own site, choose{' '}
          <A to="/projects/new?type=house">One house</A> in New project. If a plot cannot take a house, the
          button says why.
        </p>
        <h3>1. Describe it</h3>
        <p>
          Set the site size or outline, the road side, north and the setbacks. Then the floors, bedrooms,
          baths, parking and rooms you need. Mark each room as required or preferred. The panel shows how much
          area each floor has and how much your rooms use.
        </p>
        <Note>
          <p>
            The setbacks are ones you enter. They are not looked up for your authority, so confirm them before
            relying on the plan.
          </p>
        </Note>
        <h3>2. Generate and compare</h3>
        <p>
          You get up to three plans that meet everything marked required. Compare them at one scale, with what
          each gives up. If nothing fits, you are told which requirement is the problem and a change that
          would solve it. Nothing you asked for is dropped quietly.
        </p>
        <Fig src="house-compare" alt="Three house plans compared at one scale" />
        <h3>3. Edit</h3>
        <ul>
          <li>Drag a wall, or select a room and type its size. Neighbouring rooms adjust.</li>
          <li>Drag doors and windows along their walls, and rename rooms.</li>
          <li>Lock a room or the stairs, then rearrange the rest around it.</li>
          <li>
            A change that breaks something, such as a bedroom with no door, is shown in red with the reason
            and is not kept.
          </li>
          <li>
            Each drag is one undo step (<Kbd>{keyLabel('mod+z')}</Kbd>).
          </li>
        </ul>
        <Fig src="house-plan" alt="Editing a floor plan with a room selected" />
        <h3>4. See it in 3D</h3>
        <p>
          Look from above, cut away the walls, separate the floors or walk through. Walls between you and the
          room are hidden. The room you select stays selected between plan and 3D.
        </p>
        <Fig src="house-3d" alt="Furnished cutaway of a house" />
        <h3>If the plot changes</h3>
        <p>
          When a new layout moves or reshapes a plot, its house is marked for review and the earlier version
          is kept. You choose the plot it belongs to now. It is never moved to another plot because the number
          matches.
        </p>
        <h3>Drawings</h3>
        <p>
          Export a dimensioned PDF, SVG or DXF with an area schedule. They are concept drawings and say so. An
          architect and a structural engineer need to review them.
        </p>
      </>
    ),
  },
];
