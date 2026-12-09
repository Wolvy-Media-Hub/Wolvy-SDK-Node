// Settings of the integration suite, from the environment. The suite runs against a real copy
// of the Developer API with a seeded database; without WOLVY_IT_BASE_URL every
// test is skipped, so `npm run test:integration` is safe anywhere.
//
//   WOLVY_IT_BASE_URL                e.g. http://127.0.0.1:8231/v1
//   WOLVY_IT_API_KEY                 a key of the seeded account with every scope
//   WOLVY_IT_API_KEY_READ_ONLY       a key of the same account with only videos:read
//   WOLVY_IT_API_KEY_ONE_PER_MINUTE  a key limited to one request a minute
//   WOLVY_IT_API_KEY_OTHER_ACCOUNT   a key of a second account
//   WOLVY_IT_VIEWER_SECRET           the seeded account's viewer signing secret
//   WOLVY_IT_ACCOUNT_ID              the seeded account's id
// For the webhook deliveries (skipped when unset):
//   WOLVY_IT_DISPATCH_CMD            runs the API's webhook delivery worker once, trusting the CA
//                                    that signed WOLVY_IT_TLS_CERT; https_proxy is set by the test
//   WOLVY_IT_WEBHOOK_HOST            a public host name the receiver's certificate is for (example.com)
//   WOLVY_IT_WEBHOOK_PROXY_PORT      local port of the receiver (a CONNECT proxy + TLS server)
//   WOLVY_IT_TLS_CERT, WOLVY_IT_TLS_KEY
//   WOLVY_IT_POLLER_CMD              runs the API's event poller once
//   WOLVY_IT_DB_CMD                  makes one named change to the local copy's data, run as
//                                    `<cmd> <step> <account id> [bytes]`:
//       security-event           records a critical drm_device_revoked security event of the
//                                account: viewer user-8813, video a1b2c3d4e5f60718293a,
//                                source web, IP 203.0.113.24, country EG
//       storage-available        sets the account's available storage to <bytes>
//       forget-usage-thresholds  forgets the usage thresholds already announced to the account
//                                (each is announced once per period), so the suite can run again
//
// The seed the suite expects: account WOLVY_IT_ACCOUNT_ID with an active Multi-DRM plan, a
// viewer signing secret, folders 7 and 9, and seven videos (three ready,
// one playable, one processing, one queued, one failed); a second account with one video.

const e = process.env;

export const IT = e.WOLVY_IT_BASE_URL
  ? {
      baseUrl: e.WOLVY_IT_BASE_URL,
      apiKey: e.WOLVY_IT_API_KEY,
      readOnlyKey: e.WOLVY_IT_API_KEY_READ_ONLY,
      onePerMinuteKey: e.WOLVY_IT_API_KEY_ONE_PER_MINUTE,
      otherAccountKey: e.WOLVY_IT_API_KEY_OTHER_ACCOUNT,
      viewerSecret: e.WOLVY_IT_VIEWER_SECRET,
      accountId: Number(e.WOLVY_IT_ACCOUNT_ID),
      dispatchCmd: e.WOLVY_IT_DISPATCH_CMD,
      pollerCmd: e.WOLVY_IT_POLLER_CMD,
      dbCmd: e.WOLVY_IT_DB_CMD,
      webhookHost: e.WOLVY_IT_WEBHOOK_HOST ?? 'example.com',
      proxyPort: Number(e.WOLVY_IT_WEBHOOK_PROXY_PORT ?? 8232),
      tlsCert: e.WOLVY_IT_TLS_CERT,
      tlsKey: e.WOLVY_IT_TLS_KEY,
    }
  : null;

export const SKIP = IT ? false : 'WOLVY_IT_BASE_URL is not set (see test/integration/env.mjs)';
export const SKIP_WEBHOOKS = SKIP || (IT.dispatchCmd && IT.tlsCert && IT.tlsKey ? false : 'WOLVY_IT_DISPATCH_CMD / TLS files not set');
export const SKIP_POLLER = SKIP_WEBHOOKS || (IT.pollerCmd && IT.dbCmd ? false : 'WOLVY_IT_POLLER_CMD / WOLVY_IT_DB_CMD not set');

/** The seeded videos of the main account, newest first. */
export const SEEDED_VIDEOS = [
  { id: 'b1000000000000000006', status: 'failed' },
  { id: 'b1000000000000000005', status: 'queued' },
  { id: 'b1000000000000000004', status: 'processing' },
  { id: 'b1000000000000000003', status: 'playable' },
  { id: 'b1000000000000000002', status: 'ready' },
  { id: 'b1000000000000000001', status: 'ready' },
  { id: 'a1b2c3d4e5f60718293a', status: 'ready' },
];
export const OTHER_ACCOUNT_VIDEO = 'c9000000000000000001';
