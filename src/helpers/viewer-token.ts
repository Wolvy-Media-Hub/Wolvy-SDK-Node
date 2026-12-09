import { createHmac } from 'node:crypto';

/** Shortest lifetime the API issues, in seconds. */
export const VIEWER_TOKEN_MIN_TTL = 60;
/** Longest lifetime the API issues, in seconds (24 hours). */
export const VIEWER_TOKEN_MAX_TTL = 86400;
/** Longest viewer id, in UTF-8 bytes. */
export const VIEWER_ID_MAX_BYTES = 64;
/** Most days a token can allow a download for. The account's own days still apply. */
export const VIEWER_TOKEN_MAX_DOWNLOAD_DAYS = 30;

export interface SignViewerTokenOptions {
  /**
   * The Wolvy video id the token plays (its `video` claim). Required: Wolvy refuses a token
   * that names no video, so a token copied out of one page cannot open your other videos.
   */
  video: string;
  /** The signing time, as Unix seconds or a Date. Default: now. `exp` is `now + ttlSeconds`. */
  now?: number | Date;
  /**
   * Offline downloads in your own app (Wolvy mobile SDKs 1.0.0 or later; never in a browser):
   * `true` for the account's number of days, or a whole number from 1 to 30 for fewer. Wolvy
   * uses the smaller of the token's days and the account's. Absent or `false`: the token only
   * streams. Adds the `dl` claim after `video`. Downloads of a viewer id containing "/" cannot be
   * revoked through the API (`viewers.revokeDownloads()` needs the id in the path). A viewer id
   * of "." or ".." cannot be in a path at all, so a download token for it is refused.
   */
  allowDownload?: boolean | number;
}

/**
 * Sign a viewer token (`vt`) for one video locally, with no API call:
 *
 *     payload = base64url(JSON {"vid": viewerId, "exp": now + ttlSeconds, "video": videoId[, "dl": true | days]})
 *     vt      = payload + "." + base64url(HMAC-SHA256(secret, payload))
 *
 * The result is byte-identical to the `vt` of `POST /v1/videos/{id}/playback-tokens`
 * for the same viewer id, video, lifetime, second and download claim, because the same rules
 * apply: the id is trimmed of spaces, tabs, line breaks, NUL and vertical tab at both ends and
 * must then be 1–64 UTF-8 bytes; the lifetime is a whole number from 60 to 86400 seconds; the
 * JSON is written as PHP's json_encode writes it (`/` as `\/`, non-ASCII as `\uXXXX`).
 *
 * `secret` is the account's signing secret (dashboard: Settings → Watermark → Signing
 * secret), used as the text shown there — never hex-decoded. Keep it on your server.
 *
 * Throws TypeError or RangeError for input the API would refuse, and TypeError when
 * `options.video` is missing. `options.allowDownload` other than `true`, `false` or 1–30 throws
 * too (TypeError for another type, RangeError for another number).
 */
export function signViewerToken(
  viewerId: string,
  ttlSeconds: number,
  secret: string,
  options: SignViewerTokenOptions,
): string {
  if (typeof viewerId !== 'string') {
    throw new TypeError('signViewerToken: viewerId must be a string.');
  }
  const vid = phpTrim(viewerId);
  if (vid === '') {
    throw new RangeError('signViewerToken: viewerId must not be empty.');
  }
  if (hasLoneSurrogate(vid)) {
    throw new RangeError('signViewerToken: viewerId is not valid Unicode text.');
  }
  if (Buffer.byteLength(vid, 'utf8') > VIEWER_ID_MAX_BYTES) {
    throw new RangeError(`signViewerToken: viewerId must be at most ${VIEWER_ID_MAX_BYTES} bytes (UTF-8).`);
  }
  if (
    typeof ttlSeconds !== 'number' ||
    !Number.isInteger(ttlSeconds) ||
    ttlSeconds < VIEWER_TOKEN_MIN_TTL ||
    ttlSeconds > VIEWER_TOKEN_MAX_TTL
  ) {
    throw new RangeError(
      `signViewerToken: ttlSeconds must be a whole number from ${VIEWER_TOKEN_MIN_TTL} to ${VIEWER_TOKEN_MAX_TTL}.`,
    );
  }
  if (typeof secret !== 'string' || secret === '') {
    throw new TypeError('signViewerToken: secret must be a non-empty string (the account signing secret).');
  }

  const video = (options as Partial<SignViewerTokenOptions> | undefined)?.video;
  if (video === undefined || video === null) {
    throw new TypeError(
      'signViewerToken: options.video is required. Wolvy refuses a token that names no video; sign one token per video.',
    );
  }
  if (typeof video !== 'string' || !VIDEO_ID.test(video)) {
    throw new RangeError('signViewerToken: options.video must be a Wolvy video id (1-64 letters, digits, "-" or "_").');
  }

  const dl = downloadClaim(options.allowDownload);
  if (dl !== null && (vid === '.' || vid === '..')) {
    throw new RangeError(
      `signViewerToken: a viewer id of '${vid}' cannot be used with allowDownload, because its downloads ` +
        'could not be revoked (viewers.revokeDownloads() needs the id in a URL path). Use another viewer id.',
    );
  }

  const exp = unixSeconds(options.now) + ttlSeconds;
  // The API's order: vid, exp, video, then dl only when a download is allowed.
  const claim = dl === null ? '' : `,"dl":${dl === true ? 'true' : String(dl)}`;
  const json = `{"vid":${phpJsonString(vid)},"exp":${exp},"video":${phpJsonString(video)}${claim}}`;
  const payload = Buffer.from(json, 'utf8').toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

/** A Wolvy video id, as the player accepts it. */
const VIDEO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The `dl` claim: true, or 1 to 30 days; null (no claim) for undefined, null or false. */
function downloadClaim(value: unknown): true | number | null {
  if (value === undefined || value === null || value === false) return null;
  if (value === true) return true;
  if (typeof value !== 'number') {
    throw new TypeError('signViewerToken: options.allowDownload must be true, false or a number of days.');
  }
  if (!Number.isInteger(value) || value < 1 || value > VIEWER_TOKEN_MAX_DOWNLOAD_DAYS) {
    throw new RangeError(
      `signViewerToken: options.allowDownload must be true, false or a whole number of days from 1 to ${VIEWER_TOKEN_MAX_DOWNLOAD_DAYS}.`,
    );
  }
  return value;
}

/**
 * The video a viewer token names, read WITHOUT checking its signature; null when it names
 * none or is not a token. For catching mix-ups early, never for access decisions.
 */
export function viewerTokenVideo(viewerToken: string): string | null {
  const payload = decodePayload(viewerToken);
  if (payload === undefined) return null;
  const video = payload['video'];
  return typeof video === 'string' && video !== '' ? video : null;
}

/** The token's payload, or undefined when it is not a token this SDK can read. */
export function decodePayload(viewerToken: string): Record<string, unknown> | undefined {
  if (typeof viewerToken !== 'string') return undefined;
  const parts = viewerToken.split('.');
  const payload = parts[0];
  if (parts.length !== 2 || payload === undefined || payload === '') return undefined;
  try {
    const value: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function unixSeconds(now: number | Date | undefined): number {
  if (now === undefined) return Math.floor(Date.now() / 1000);
  const seconds = now instanceof Date ? Math.floor(now.getTime() / 1000) : now;
  if (typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 0) {
    throw new TypeError('signViewerToken: options.now must be whole Unix seconds or a valid Date.');
  }
  return seconds;
}

/** PHP's trim(): only " \t\n\r\0\x0B", not every Unicode space as String.prototype.trim. */
export function phpTrim(value: string): string {
  return value.replace(/^[ \t\n\r\0\x0B]+|[ \t\n\r\0\x0B]+$/g, '');
}

function hasLoneSurrogate(value: string): boolean {
  return /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(value);
}

/** A JSON string literal exactly as PHP's json_encode() (no flags) writes it. */
export function phpJsonString(value: string): string {
  let out = '"';
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    switch (c) {
      case 0x22:
        out += '\\"';
        break;
      case 0x5c:
        out += '\\\\';
        break;
      case 0x2f:
        out += '\\/';
        break;
      case 0x08:
        out += '\\b';
        break;
      case 0x0c:
        out += '\\f';
        break;
      case 0x0a:
        out += '\\n';
        break;
      case 0x0d:
        out += '\\r';
        break;
      case 0x09:
        out += '\\t';
        break;
      default:
        // Control characters and everything outside ASCII as \uXXXX (UTF-16 units, so a
        // character outside the BMP becomes its surrogate pair), lower-case hex. DEL stays raw.
        out += c < 0x20 || c > 0x7f ? `\\u${c.toString(16).padStart(4, '0')}` : value[i];
    }
  }
  return `${out}"`;
}
