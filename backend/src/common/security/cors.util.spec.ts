import { createCorsOriginCheck } from './cors.util';

describe('createCorsOriginCheck', () => {
  const check = createCorsOriginCheck(['https://dashboard.example.com']);
  const run = (origin: string | undefined) => {
    const callback = jest.fn();
    check(origin, callback);
    return callback.mock.calls[0];
  };

  it('allows requests without an Origin header (webhooks, curl, same-origin GET)', () => {
    expect(run(undefined)).toEqual([null, true]);
  });

  it('allows listed origins', () => {
    expect(run('https://dashboard.example.com')).toEqual([null, true]);
  });

  it('withholds CORS headers from unlisted origins without failing the request', () => {
    // An error here would turn proxied same-origin POST/PATCH requests into 500s
    expect(run('https://my-app.vercel.app')).toEqual([null, false]);
  });
});
