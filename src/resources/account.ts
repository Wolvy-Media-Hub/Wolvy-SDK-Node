import type { RawAnswer, RequestOptions } from '../http.js';
import type { Account as AccountObject, Health as HealthObject, PlayerSettings } from '../types.js';
import { APIResource } from './resource.js';

export class Health extends APIResource {
  /**
   * GET /health — liveness of the API and its database. Needs no scope; the path has no /v1.
   * `status` is "ok", or "degraded" with `database` "unreachable": the API answers that with
   * HTTP 503, and it is returned here, not retried or thrown. A 5xx without a health body is
   * retried and thrown as usual.
   */
  check(options?: RequestOptions): Promise<HealthObject> {
    return this._client.request<HealthObject>({ method: 'GET', path: '/health', root: true, options, accept: isHealthAnswer });
  }
}

/** A 503 whose body is the health object: the "degraded" answer. */
function isHealthAnswer(answer: RawAnswer): boolean {
  if (answer.status !== 503) return false;
  try {
    const body: unknown = JSON.parse(answer.text);
    return typeof body === 'object' && body !== null && (body as { object?: unknown }).object === 'health';
  } catch {
    return false;
  }
}

export class Account extends APIResource {
  /** GET /v1/account — the key's account, plan, scopes and limits. `id` is the account id embed URLs use. Scope account:read. */
  retrieve(options?: RequestOptions): Promise<AccountObject> {
    return this._request('GET', '/account', { options });
  }

  /** GET /v1/settings/player — the account-wide player settings (read-only). Scope account:read. */
  retrievePlayerSettings(options?: RequestOptions): Promise<PlayerSettings> {
    return this._request('GET', '/settings/player', { options });
  }
}
