/**
 * Turbopack loader, applied only when the data source is "api" (next.config.ts): keeps demo code and
 * data out of the bundle. The seed becomes an empty store, and the `data/api/*` switches import the
 * server implementation in place of the demo one.
 */
const EMPTY_SEED = `export const SEED_VERSION = 0;
export const buildSeed = () => new Proxy({ version: 0, company: {} }, { get: (t, k) => (k in t ? t[k] : []) });
`;

module.exports = function stripDemo(source) {
  if (/[\\/]seed[\\/]index\.ts$/.test(this.resourcePath)) return EMPTY_SEED;
  return source.replace(/^(import \* as demo from ")\.\.\/demo\//m, "$1../remote/");
};
