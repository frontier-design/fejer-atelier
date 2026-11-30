import type { ComponentType } from 'react';
import { Studio } from './studio/Studio';
import { Web1 } from './web-1/Web1';

/** one page per path; anything unknown opens the logo studio */
const ROUTES: Record<string, ComponentType> = {
  '/': Studio,
  '/web-1': Web1,
};

export function App() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const Page = ROUTES[path] ?? Studio;
  return <Page />;
}
