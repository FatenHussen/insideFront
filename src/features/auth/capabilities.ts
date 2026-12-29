import { useSession } from './sessionStore';
import type { DashboardSection } from '@/domain/types';

/**
 * GET /dashboard/capabilities (DASHBOARD_API.md §7.1) is the source of truth for what a
 * staff member sees: a section is present only when they hold one of its view permissions
 * AND its delivery gate is open on the server; an action is true only when they hold every
 * permission it needs. Use these instead of guessing from permission names.
 */
const NO_SECTIONS: DashboardSection[] = [];
export const useSections = (): DashboardSection[] => useSession((s) => s.capabilities?.sections ?? NO_SECTIONS);

/** The capability section with this key, or undefined (no view permission, or gate closed). */
export function useSection(key: string): DashboardSection | undefined {
  return useSession((s) => s.capabilities?.sections.find((x) => x.key === key));
}

/** True when the section is present and `actions[action]` is true. */
export function useAction(section: string, action: string): boolean {
  return useSession((s) => s.capabilities?.sections.find((x) => x.key === section)?.actions[action] === true);
}

/** Keys of the sections present, for one-off checks outside React. */
export function sectionKeys(): Set<string> {
  return new Set(useSession.getState().capabilities?.sections.map((s) => s.key) ?? []);
}
