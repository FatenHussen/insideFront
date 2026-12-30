/**
 * Section modules of the admin API. Each file owns one area of docs/DASHBOARD_API.md:
 * its types-facing interface, the HTTP implementation (through ../transport) and an
 * in-browser mock. `api` (../index.ts) exposes them next to the core client, e.g.
 * `api.brokerage.inquiries(...)`.
 */
import { accountHttp, accountMock, type AccountApi } from './account';
import { analyticsHttp, analyticsMock, type AnalyticsApi } from './analytics';
import { brokerageHttp, brokerageMock, type BrokerageApi } from './brokerage';
import { commerceHttp, commerceMock, type CommerceApi } from './commerce';
import { contentHttp, contentMock, type ContentApi } from './content';
import { investmentsHttp, investmentsMock, type InvestmentsApi } from './investments';
import { listingEntryHttp, listingEntryMock, type ListingEntryApi } from './listingEntry';
import { moderationHttp, moderationMock, type ModerationApi } from './moderation';
import { notificationsHttp, notificationsMock, type NotificationsApi } from './notifications';
import { officesHttp, officesMock, type OfficesApi } from './offices';
import { paymentsHttp, paymentsMock, type PaymentsApi } from './payments';
import { servicesHttp, servicesMock, type ServicesApi } from './services';
import { settingsHttp, settingsMock, type SettingsApi } from './settings';
import { socialHttp, socialMock, type SocialApi } from './social';
import { teamHttp, teamMock, type TeamApi } from './team';

export interface ModulesApi {
  account: AccountApi;
  analytics: AnalyticsApi;
  brokerage: BrokerageApi;
  commerce: CommerceApi;
  content: ContentApi;
  investments: InvestmentsApi;
  listingEntry: ListingEntryApi;
  moderation: ModerationApi;
  notifications: NotificationsApi;
  offices: OfficesApi;
  payments: PaymentsApi;
  services: ServicesApi;
  settings: SettingsApi;
  social: SocialApi;
  team: TeamApi;
}

export const modulesHttp: ModulesApi = {
  account: accountHttp,
  analytics: analyticsHttp,
  brokerage: brokerageHttp,
  commerce: commerceHttp,
  content: contentHttp,
  investments: investmentsHttp,
  listingEntry: listingEntryHttp,
  moderation: moderationHttp,
  notifications: notificationsHttp,
  offices: officesHttp,
  payments: paymentsHttp,
  services: servicesHttp,
  settings: settingsHttp,
  social: socialHttp,
  team: teamHttp,
};

export const modulesMock: ModulesApi = {
  account: accountMock,
  analytics: analyticsMock,
  brokerage: brokerageMock,
  commerce: commerceMock,
  content: contentMock,
  investments: investmentsMock,
  listingEntry: listingEntryMock,
  moderation: moderationMock,
  notifications: notificationsMock,
  offices: officesMock,
  payments: paymentsMock,
  services: servicesMock,
  settings: settingsMock,
  social: socialMock,
  team: teamMock,
};
