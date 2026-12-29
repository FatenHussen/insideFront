import type { ApiClient } from './contract';
import { env } from '@/config/env';
import { httpClient } from './http';
import { mockClient } from './mock/mockClient';
import { modulesHttp, modulesMock, type ModulesApi } from './modules';

/** The core client (contract.ts) plus the section modules (modules/index.ts). */
export const api: ApiClient & ModulesApi = env.apiMode === 'http' ? { ...httpClient, ...modulesHttp } : { ...mockClient, ...modulesMock };
export { ApiError } from './errors';
