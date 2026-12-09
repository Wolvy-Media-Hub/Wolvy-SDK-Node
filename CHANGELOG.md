# Changelog

All notable changes to `@wolvy/node` are listed here. The package follows [Semantic Versioning](https://semver.org/): no breaking change without a new major version.

## [2.1.1] - 2026-12-09

### Fixed
- `wolvy.health.check()` returns the API's `degraded` answer (`status: 'degraded'`, `database: 'unreachable'`, sent with HTTP 503) instead of retrying it and throwing a `WolvyAPIError`. A 5xx without that answer is retried and thrown as before.
- A header given in a call's `headers` (or in `defaultHeaders`) replaces the SDK's header of the same name in any letter case. `{ 'idempotency-key': 'k1' }` used to be sent beside the SDK's own `Idempotency-Key`, the two joined into one value with a comma.

### Security
- `signViewerToken()` with `allowDownload` refuses a viewer id of `.` or `..` with a `RangeError`, and `wolvy.viewers.revokeDownloads()` refuses it with a `TypeError` that says why. Such an id cannot be put in a URL path, so the downloads of that viewer could never be revoked. Tokens that only stream are unchanged.
- `verifyWebhook()`: `options.now` must be whole Unix seconds, 0 or more; anything else throws a `TypeError`. `NaN` used to skip the time check. The rest now matches the PHP SDK: the header's timestamp is 1 to 12 digits (it was up to 15), and the event must be a JSON object with an `id` and a string `type`.

### Changed
- The README names the dashboard page where API keys are created as Settings → API keys.

## [2.1.0] - 2026-12-09

Offline downloads: viewers can download a video and watch it offline in your own apps built on the Wolvy mobile SDKs 1.0.0 or later. The account turns it on under Settings → Offline. Nothing changes for a token that does not allow a download.

### Added
- `signViewerToken(viewerId, ttl, secret, { video, allowDownload })`: `true` for the account's number of days, or 1 to 30 for fewer. It adds the `dl` claim after `video`, byte-identical to the API. Absent or `false` adds nothing; anything else throws a `TypeError` or `RangeError`. `VIEWER_TOKEN_MAX_DOWNLOAD_DAYS` is 30.
- `PlaybackTokenCreateParams.allow_download` and `PlaybackToken.allow_download` (false, true or the days).
- `wolvy.viewers.revokeDownloads(viewerId)`: `DELETE /v1/viewers/{viewer_id}/downloads` (scope `playback:sign`). Resolves to a `DownloadsRevoked` (`viewer_id`, `revoked`). The id is trimmed as `signViewerToken()` and the API trim it. A viewer id containing `/` can be signed, but its downloads cannot be revoked through the API, so `revokeDownloads()` refuses it with a `TypeError`.
- `PlayerSettings.offline` (`OfflineSettings`: `enabled`, `days`, `devices`, `allow_software_drm`).
- The `download_refused` security event type (`details.reason` is `offline_device_limit` or `offline_revoked`).

### Security
- A path parameter of exactly `.` or `..` (a video id, tag, language code, session id or viewer id) now throws a `TypeError` before anything is sent. URL parsing removes such dot segments, so `tags.remove(videoId, '..')` used to send `DELETE /v1/videos/{videoId}` and delete the video itself.
- The client refuses an API key that contains spaces, line breaks or other control or non-ASCII characters (after trimming either end) with a `TypeError` that does not quote the key. A `WolvyConnectionError` or `WolvyTimeoutError` never repeats the key, even when the underlying fetch error quotes a header value: when the key appears anywhere in that error (its message, stack, properties or the errors it wraps), `cause` is a plain copy of the message with the key replaced by `[redacted]`.
- `baseUrl` must use `https://`; plain `http://` is accepted only for `localhost`, `127.0.0.1` and `[::1]`. The API key is never sent unencrypted.
- Redirects are no longer followed, so the `Authorization` header, the request body and the `Idempotency-Key` are only ever sent to `baseUrl`. A 3xx answer is thrown as a `WolvyAPIError` (`code: unexpected_response`) and is not retried.

### Changed
- `verifyWebhook(rawBody, header, secret, 0)`: a tolerance of `0` now skips the time check, as `Infinity` does and as in the PHP SDK, to re-verify a stored delivery. The signature is always checked. It used to require the exact second.
- `embedUrl()` throws a `RangeError` for a video id that is not 1 to 64 letters, digits, `-` or `_`, as the PHP SDK does, instead of building a URL the player refuses.
- `idempotencyKey` must be 1 to 255 printable ASCII characters, not only spaces, or `null`; anything else throws a `TypeError` before sending. An empty or blank key used to be sent as an empty header, which the API reads as no key, while the SDK still retried the `POST` as if it had one.

### Fixed
- A `DELETE` is retried only after a `429`, or after a connection error that happened before the request was sent (the name did not resolve, or the connection was refused or timed out while connecting). It used to be retried after any network error, timeout or `5xx` too. Chapters and moments are deleted by position and the rest renumbered, so a retry after a lost answer could delete the next one; any other repeated `DELETE` answered `404` for what the first attempt had deleted. A connection error before sending is now retried for a `POST` without an `Idempotency-Key` as well.
- A `PATCH` to a chapter or moment (`chapters.update`, `moments.update`) follows the same rule as a `DELETE`: it names the item by position and an edit can re-sort the list, so a repeat could change another item.

## [2.0.0] - 2026-11-22

Wolvy now refuses viewer tokens that name no video, for every account. Every token is signed for the one video it plays, so a token copied out of one page or app cannot open the account's other videos.

### Changed (breaking)
- `signViewerToken(viewerId, ttl, secret, { video })`: `options.video` is required. A 1.x call without it throws a `TypeError` instead of making a token Wolvy would refuse.
- `embedUrl(videoId, accountId, vt)` throws a `RangeError` for a token that names another video, or none.
- `PlaybackTokenCreateParams` no longer has `bind_video`: the API binds every token and refuses `bind_video: false`. `bound_to_video` is always true.

### Added
- `viewerTokenVideo(vt)`: the video a token names, read without the secret.

## [1.1.0] - 2026-11-22

### Added
- Viewer tokens bound to one video: `signViewerToken(viewerId, ttl, secret, { video })` adds a `video` claim, and `wolvy.playback.createToken(videoId, { viewer_id, bind_video: true })` asks the API for one (`bound_to_video` in the answer). Wolvy then plays that token only for that video, so a token copied out of one page cannot open the account's other videos. Without it, nothing changes.

## [1.0.1] - 2026-11-19

### Changed

- Package author is now "Wolvy" (was the company's legal name). No code change; the `User-Agent` reports `wolvy-node/1.0.1`.

## [1.0.0] - 2026-11-19

First release.

### Added

- `Wolvy` client for the Developer API v1 with one method per endpoint (54), grouped by resource: `health`, `account`, `videos`, `folders`, `tags`, `captions`, `chapters`, `moments`, `playback`, `analytics`, `usage`, `sessions`, `viewers`, `securityEvents`, `webhookEndpoints`, `webhookDeliveries`.
- Typed request parameters and answers, typed webhook events (`WolvyWebhookEvent`) and error codes.
- Cursor pagination: `await` a list for its first page, `for await` over every item, `getNextPage()`, `toArray()`.
- An `Idempotency-Key` on every POST that changes something, reused across that call's retries; overridable per call. Minting a playback token sends none unless one is passed, and is still retried.
- Retries for network errors, timeouts, 429 (following `Retry-After` / `X-RateLimit-Reset`), 409 `request_in_progress` and 5xx; per-attempt timeout; `AbortSignal` support.
- `WolvyError` hierarchy carrying the API's `code`, `type`, `param`, `requestId`, HTTP status and rate-limit headers.
- `signViewerToken()`: local viewer-token signing, byte-identical to the API's tokens and the docs' test vector (60 to 86400 seconds, 1 to 64-byte viewer ids).
- `verifyWebhook()`: constant-time `Wolvy-Signature` check with a 5-minute tolerance, returning the typed event.
- `embedUrl()`: the player's embed URL, unsigned or with a viewer token.
- ES module and CommonJS builds with type declarations; Node 18 or later; no runtime dependencies.
