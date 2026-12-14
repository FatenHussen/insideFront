import type { ApiClient } from './contract';
import { env } from '@/config/env';
import { httpClient } from './http';
import { mockClient } from './mock/mockClient';

export const api: ApiClient = env.apiMode === 'http' ? httpClient : mockClient;
export { ApiError } from './errors';
