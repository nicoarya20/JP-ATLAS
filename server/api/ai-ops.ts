/**
 * Assembles the AI operations routers (usage, prices, policy, failovers). Mounted in `./index` BEFORE
 * `aiProvidersApi`, so these static paths are matched before its `/:feature` routes.
 */
import { Elysia } from 'elysia';
import { aiFailoversApi } from './ai-providers.failovers';
import { aiPolicyApi } from './ai-providers.policy';
import { aiPricesApi } from './ai-providers.prices';
import { aiUsageApi } from './ai-providers.usage';

/** All `/api/ai-providers/{usage,prices,policy,failovers}` routes. */
export const aiOpsApi = new Elysia()
  .use(aiUsageApi)
  .use(aiPricesApi)
  .use(aiPolicyApi)
  .use(aiFailoversApi);
