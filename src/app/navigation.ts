import {
  BarChart3, ClipboardCheck, Inbox, Handshake, Building2, Sparkles, Wallet, TrendingUp,
  Megaphone, Settings2, Users, ScrollText, type LucideIcon,
} from 'lucide-react';
import type { Permission } from '@/domain/rbac';

export type Phase = 'D1' | 'D2' | 'D3';

export interface NavItem {
  key: string;
  path: string;
  icon: LucideIcon;
  /**
   * Visible if the staff member holds ANY of these (from GET /dashboard/capabilities).
   * They mirror the view permissions of the matching API sections (DASHBOARD_API.md §7.1);
   * an empty list means every signed-in staff member.
   */
  any: readonly Permission[];
  phase: Phase;
  /** SRS requirement IDs this section implements. */
  requirements: string[];
  ready: boolean;
}

export interface NavGroup { key: 'operations' | 'business' | 'system'; items: NavItem[] }

/** Sections follow R06 §6 "الشاشات والأقسام". */
export const NAV: NavGroup[] = [
  {
    key: 'operations',
    items: [
      // GET /dashboard/overview answers every staff member, with only the counters they may read.
      { key: 'kpis', path: '/kpis', icon: BarChart3, any: [], phase: 'D1', requirements: ['FR-ADM-10'], ready: true },
      { key: 'review', path: '/review', icon: ClipboardCheck, any: ['listings.review', 'listing_reports.manage', 'organizations.review'], phase: 'D1', requirements: ['FR-ADM-01'], ready: true },
      { key: 'requests', path: '/requests', icon: Inbox, any: ['requests.view', 'requests.view_all'], phase: 'D1', requirements: ['FR-ADM-02'], ready: true },
      { key: 'inquiries', path: '/inquiries', icon: Handshake, any: ['inquiries.view', 'inquiries.view_all', 'inquiries.assign'], phase: 'D1', requirements: ['FR-ADM-03'], ready: false },
      { key: 'services', path: '/services', icon: Sparkles, any: ['service_requests.view', 'service_requests.view_all', 'social_publications.manage'], phase: 'D1', requirements: ['FR-ADM-08'], ready: false },
    ],
  },
  {
    key: 'business',
    items: [
      { key: 'offices', path: '/offices', icon: Building2, any: ['organizations.view', 'packages.view', 'subscriptions.view', 'discounts.view', 'promotions.view'], phase: 'D1', requirements: ['FR-ADM-05', 'FR-ADM-06', 'FR-ADM-07'], ready: false },
      { key: 'finance', path: '/finance', icon: Wallet, any: ['commissions.collect', 'brokerage_reports.view'], phase: 'D2', requirements: ['FR-ADM-13'], ready: false },
      { key: 'investment', path: '/investment', icon: TrendingUp, any: ['investments.view'], phase: 'D3', requirements: ['FR-ADM-14'], ready: false },
      { key: 'content', path: '/content', icon: Megaphone, any: ['content.view', 'campaigns.view', 'customers.view'], phase: 'D1', requirements: ['FR-ADM-09', 'FR-ADM-15'], ready: false },
    ],
  },
  {
    key: 'system',
    items: [
      { key: 'settings', path: '/settings', icon: Settings2, any: ['catalog.view', 'brokerage_terms.view', 'exchange_rates.view', 'settings.view'], phase: 'D1', requirements: ['FR-ADM-04', 'FR-ADM-11'], ready: false },
      { key: 'team', path: '/team', icon: Users, any: ['staff.view', 'roles.view', 'permissions.view'], phase: 'D1', requirements: ['FR-ADM-12'], ready: false },
      { key: 'audit', path: '/audit', icon: ScrollText, any: ['audit.view'], phase: 'D1', requirements: ['FR-ADM-12'], ready: true },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV.flatMap((g) => g.items);
