export type CorsOriginCallback = (err: Error | null, allow?: boolean) => void;

/**
 * CORS origin check for `app.enableCors`.
 *
 * An unlisted origin gets no CORS headers (`allow = false`) rather than an error. CORS is
 * enforced by the browser, so a real cross-origin page still can't read responses or send
 * preflighted requests (JSON POST/PATCH/DELETE). Raising an error instead turned every such
 * request into a 500, which broke same-origin requests forwarded by a proxy: browsers send
 * `Origin` on POST/PATCH even to their own site, and Vercel's `/api` rewrite passes it on.
 */
export function createCorsOriginCheck(allowedOrigins: string[]) {
  return (origin: string | undefined, callback: CorsOriginCallback) => {
    callback(null, !origin || allowedOrigins.includes(origin));
  };
}
