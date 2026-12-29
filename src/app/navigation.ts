import {
  BarChart3, ClipboardCheck, Inbox, Handshake, Building2, Sparkles, Wallet, TrendingUp, Home,
  Megaphone, Settings2, Users, ScrollText, type LucideIcon,
} from 'lucide-react';
import type { Permission } from '@/domain/rbac';
import type { Capabilities } from '@/domain/types';

export type Phase = 'D1' | 'D2' | 'D3';

export interface NavItem {
  key: string;
  path: string;
  icon: LucideIcon;
  /**
   * Capability sections (GET /dashboard/capabilities, DASHBOARD_API.md §7.1) that open this
   * item: it shows when ANY of them is present. The server drops a section whose delivery
   * gate is closed, so gated items disappear on their own.
   */
  sections: readonly string[];
  /**
   * Extra permissions that also open it, for screens whose list route accepts a permission
   * the section map does not use as a view permission (e.g. the office verification queue
   * needs organizations.review). Never used for gated items.
   */
  any?: readonly Permission[];
  /** Every signed-in staff member. */
  everyone?: boolean;
  phase: Phase;
  /** SRS requirement IDs this section implements. */
  requirements: string[];
}

export interface NavGroup { key: 'operations' | 'business' | 'system'; items: NavItem[] }

/** Sections follow R06 §6 "الشاشات والأقسام" and the backend's sidebar grouping. */
export const NAV: NavGroup[] = [
  {
    key: 'operations',
    items: [
      // GET /dashboard/overview answers every staff member, with only the counters they may read.
      { key: 'kpis', path: '/kpis', icon: BarChart3, sections: ['analytics'], everyone: true, phase: 'D1', requirements: ['FR-ADM-10'] },
      { key: 'review', path: '/review', icon: ClipboardCheck, sections: ['reviews'], any: ['listings.review', 'listing_reports.manage', 'organizations.review'], phase: 'D1', requirements: ['FR-ADM-01'] },
      { key: 'listings', path: '/listings', icon: Home, sections: ['listings'], any: ['listings.view', 'listings.follow_up'], phase: 'D1', requirements: ['FR-LST-04', 'FR-LST-06', 'FR-LST-10'] },
      { key: 'requests', path: '/requests', icon: Inbox, sections: ['requests'], any: ['requests.view', 'requests.view_all'], phase: 'D1', requirements: ['FR-ADM-02'] },
      { key: 'inquiries', path: '/inquiries', icon: Handshake, sections: ['inquiries', 'brokerage_terms'], any: ['inquiries.view', 'inquiries.view_all', 'inquiries.assign', 'brokerage_terms.view'], phase: 'D1', requirements: ['FR-ADM-03', 'FR-ADM-11'] },
      { key: 'services', path: '/services', icon: Sparkles, sections: ['service_requests'], any: ['service_requests.view', 'service_requests.view_all', 'service_catalog.manage'], phase: 'D1', requirements: ['FR-ADM-08'] },
    ],
  },
  {
    key: 'business',
    items: [
      { key: 'offices', path: '/offices', icon: Building2, sections: ['organizations', 'packages', 'discounts', 'promotions'], any: ['organizations.view', 'packages.view', 'subscriptions.view', 'discounts.view', 'promotions.view'], phase: 'D1', requirements: ['FR-ADM-05', 'FR-ADM-06', 'FR-ADM-07'] },
      { key: 'finance', path: '/finance', icon: Wallet, sections: ['social_publications', 'payments'], phase: 'D2', requirements: ['FR-OFC-08', 'FR-ADM-13'] },
      { key: 'investment', path: '/investment', icon: TrendingUp, sections: ['investments'], phase: 'D3', requirements: ['FR-ADM-14', 'FR-INV-01'] },
      { key: 'content', path: '/content', icon: Megaphone, sections: ['content', 'campaigns'], any: ['content.view', 'campaigns.view'], phase: 'D1', requirements: ['FR-ADM-09', 'FR-ADM-15'] },
    ],
  },
  {
    key: 'system',
    items: [
      { key: 'settings', path: '/settings', icon: Settings2, sections: ['catalog', 'exchange_rates', 'settings'], any: ['catalog.view', 'exchange_rates.view', 'settings.view'], phase: 'D1', requirements: ['FR-ADM-04'] },
      { key: 'team', path: '/team', icon: Users, sections: ['staff', 'roles', 'customers'], any: ['staff.view', 'roles.view', 'permissions.view', 'customers.view'], phase: 'D1', requirements: ['FR-ADM-12', 'FR-ADM-15'] },
      { key: 'audit', path: '/audit', icon: ScrollText, sections: ['audit'], any: ['audit.view'], phase: 'D1', requirements: ['FR-ADM-12'] },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((g) => g.items);

export const navItem = (key: string) => ALL_NAV_ITEMS.find((i) => i.key === key)!;

/** Whether the staff member may open this item: a capability section, or one of its extra permissions. */
export function canSeeNav(item: NavItem, capabilities: Capabilities | null | undefined, permissions: readonly string[] | undefined): boolean {
  if (item.everyone) return true;
  const present = new Set(capabilities?.sections.map((s) => s.key) ?? []);
  if (item.sections.some((s) => present.has(s))) return true;
  return !!item.any?.some((p) => permissions?.includes(p));
}
