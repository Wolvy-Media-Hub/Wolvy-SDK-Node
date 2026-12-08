import { decodePayload, viewerTokenVideo } from './viewer-token.js';

/** The player host. */
export const EMBED_BASE_URL = 'https://embed.wolvy.stream';

/** A Wolvy video id, as the player accepts it. */
const VIDEO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The embed URL of a video, as every video object's `embed_url` and the playback-token
 * answer build it:
 *
 *     https://embed.wolvy.stream/{videoId}/{base64(accountId)}[?vt={viewerToken}]
 *
 * `accountId` is the number from `GET /v1/account` (`wolvy.account.retrieve()` → `id`);
 * it is base64-encoded as text here (42 → `NDI=`). Add a viewer token from
 * signViewerToken() for signed playback, signed for the same video: a token that names another
 * video, or none, throws a RangeError here, as Wolvy would refuse it at playback. A `videoId`
 * that is not 1-64 letters, digits, "-" or "_" throws a RangeError too. Put the URL in an iframe with
 * `allow="autoplay; fullscreen; encrypted-media; picture-in-picture"`; opened directly in
 * a browser it shows a 403 page (no Referer), which is the domain check working.
 */
export function embedUrl(videoId: string, accountId: number | string, viewerToken?: string | null): string {
  if (typeof videoId !== 'string' || videoId === '') {
    throw new TypeError('embedUrl: videoId must be a non-empty string.');
  }
  // The player accepts [A-Za-z0-9_-]{1,64}; anything else is an error page.
  if (!VIDEO_ID.test(videoId)) {
    throw new RangeError('embedUrl: videoId must be a Wolvy video id (1-64 letters, digits, "-" or "_").');
  }
  const account =
    typeof accountId === 'number'
      ? Number.isSafeInteger(accountId) && accountId > 0
        ? String(accountId)
        : null
      : typeof accountId === 'string' && /^[1-9]\d*$/.test(accountId)
        ? accountId
        : null;
  if (account === null) {
    throw new TypeError('embedUrl: accountId must be the positive whole account id from GET /v1/account.');
  }
  const base = `${EMBED_BASE_URL}/${encodeURIComponent(videoId)}/${Buffer.from(account, 'utf8').toString('base64')}`;
  if (viewerToken === undefined || viewerToken === null || viewerToken === '') return base;
  if (typeof viewerToken !== 'string') {
    throw new TypeError('embedUrl: viewerToken must be a string.');
  }
  if (decodePayload(viewerToken) !== undefined) {
    const named = viewerTokenVideo(viewerToken);
    if (named === null) {
      throw new RangeError(`embedUrl: this viewer token names no video, and Wolvy refuses such tokens. Sign it for ${videoId}.`);
    }
    if (named !== videoId) {
      throw new RangeError(`embedUrl: this viewer token is for video ${named}, not ${videoId}. Sign one token per video.`);
    }
  }
  return `${base}?vt=${encodeURIComponent(viewerToken)}`;
}
