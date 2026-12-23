/**
 * La build dei test ha i file statici dove li mette Vercel, in `/_next/static/immutable/` (#320). Lì lo
 * decide il suo adattatore, qui questo, che `e2e.mjs` passa a `next build` e a `next start`.
 *
 * Perché: `build-sw.mjs` cercava la libreria della mappa in `static/chunks/`, che c'è ovunque tranne in
 * produzione. CI verde, deploy rotto. L'altra disposizione resta provata da `npm run build`, nel job
 * `verifica`. In `next.config.ts` non va: è un'opzione degli adattatori, non delle app.
 */
const adapter = {
	name: "come-vercel",
	modifyConfig: (config) => ({ ...config, supportsImmutableAssets: true }),
};

export default adapter;
