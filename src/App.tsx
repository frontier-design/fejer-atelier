import type { ComponentType } from 'react';
import { Studio } from './studio/Studio';
import { Project } from './web-1/Project';
import { Web1 } from './web-1/Web1';

/** one page per path; anything unknown opens the logo studio */
const ROUTES: Record<string, ComponentType> = {
  '/': Studio,
  '/web-1': Web1,
  '/web-1/project': Project,
};

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const Page = ROUTES[path] ?? Studio;
  return <Page />;
}
