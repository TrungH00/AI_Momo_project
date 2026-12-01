import { useSyncExternalStore } from 'react';
import { destinations, reportHub, reportRoutes } from '../features/navigation/destinations';

const aliases = new Map([
  ['#/ai-analysis', reportRoutes.analysis],
  ['#/link-intelligence', reportRoutes.link],
  ['#/case-workspace', reportRoutes.case],
]);

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function getHash() {
  return window.location.hash;
}

export function useWorkspaceDestination() {
  const hash = useSyncExternalStore(subscribe, getHash);
  const separator = hash.indexOf('?');
  const path = separator === -1 ? hash : hash.slice(0, separator);
  const params = new URLSearchParams(separator === -1 ? '' : hash.slice(separator + 1));
  const destination = destinations.find(({ href }) => href === (aliases.get(path) ?? path)) ?? reportHub;
  return { destination, params };
}
