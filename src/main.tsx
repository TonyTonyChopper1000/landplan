import { StrictMode, lazy, Suspense, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import { useRoute } from './router';
import { useUi } from './state/ui';
import { Workspace } from './App';
import { hydratePrefs } from './state/persist';

void hydratePrefs();

const Landing = lazy(() => import('./features/landing/Landing').then((m) => ({ default: m.Landing })));
const ProjectsPage = lazy(() =>
  import('./features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
);
const DocsPage = lazy(() => import('./features/docs/DocsPage').then((m) => ({ default: m.DocsPage })));
const ViewerPage = lazy(() =>
  import('./features/three/render/ViewerPage').then((m) => ({ default: m.ViewerPage })),
);
const NewProject = lazy(() =>
  import('./features/projects/NewProject').then((m) => ({ default: m.NewProject })),
);

function Root() {
  const route = useRoute();
  const theme = useUi((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    document.title = {
      landing: 'LandPlan Studio. Plan the land, design the home',
      projects: 'Projects, LandPlan Studio',
      new: 'New project, LandPlan Studio',
      docs: 'User guide, LandPlan Studio',
      view: 'Project view, LandPlan Studio',
      workspace: 'LandPlan Studio',
      scratch: 'LandPlan Studio',
    }[route.name];
  }, [route.name]);
  const fallback = <div className="bg-ground h-full" />;
  return (
    <Suspense fallback={fallback}>
      {route.name === 'landing' && <Landing />}
      {route.name === 'projects' && <ProjectsPage />}
      {route.name === 'new' && <NewProject />}
      {route.name === 'workspace' && <Workspace key={route.id} projectId={route.id} />}
      {route.name === 'scratch' && <Workspace key="scratch" />}
      {route.name === 'docs' && <DocsPage section={route.section} />}
      {route.name === 'view' && <ViewerPage key={route.id} id={route.id} />}
    </Suspense>
  );
}

// Old share links (/#s=…) open the scratch studio.
if (window.location.pathname === '/' && /[#&]s=/.test(window.location.hash))
  history.replaceState(null, '', `/studio${window.location.hash}`);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
