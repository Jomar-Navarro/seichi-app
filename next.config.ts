import type { NextConfig } from "next";

// Gli avatar sono serviti dallo Storage di Supabase: next/image accetta host
// remoti solo se dichiarati esplicitamente.
//
// Se la variabile manca falliamo qui invece di degradare a `remotePatterns: []`:
// quella lista vuota farebbe compilare tutto e poi esplodere a runtime dentro
// next/image, mandando in 500 la dashboard e ogni pagina impostazioni per
// chiunque abbia un avatar. Meglio un errore esplicito di configurazione.
if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL non è definita: serve a autorizzare l'host degli avatar in next/image. Controlla .env.local (o le env del deploy).",
  );
}

// Stessa logica per l'URL pubblico dell'app: è la base dei link spediti per
// email (conferma registrazione, recupero password, cambio email). Il controllo
// vive QUI e non solo in lib/site-url.ts perché le NEXT_PUBLIC_* vengono
// sostituite come costanti in fase di compilazione: un throw dentro un modulo
// applicativo scatterebbe alla prima esecuzione dell'action, cioè addosso a un
// utente, mentre next.config.ts gira durante il build e fa fallire il deploy.
if (!process.env.NEXT_PUBLIC_SITE_URL) {
  throw new Error(
    "NEXT_PUBLIC_SITE_URL non è definita: è la base dei link inviati per email (conferma registrazione, recupero password, cambio email). Senza, l'app spedirebbe link a localhost senza segnalare nulla. Controlla .env.local (o le env del deploy).",
  );
}
// La chiave degli avvisi sul telefono (#167): senza, nessuno potrebbe accenderli e la pagina direbbe
// solo «riprova». Pretesa dove conta, il deploy di produzione: in sviluppo e in CI non si spedisce.
if (process.env.VERCEL_ENV === "production" && !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
  throw new Error("NEXT_PUBLIC_VAPID_PUBLIC_KEY non è definita: la stampa `node scripts/push-keys.mjs`.");
}


const supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname;

const nextConfig: NextConfig = {
  allowedDevOrigins: ["172.30.224.1", "192.168.1.224", "192.168.1.*"],
  compiler: {
    /*
     * #233 — il service worker nasce QUI, durante `next build`, e finisce in
     * `public/sw.js`: un file statico, non una route che Vercel possa
     * rieseguire a runtime. Il perché sta in `scripts/build-sw.mjs`.
     * L'hook gira dopo la compilazione (`.next/static` esiste) e prima della
     * generazione statica; se lancia, la build fallisce.
     * Import dinamico: `next dev` non lo chiama, e non deve caricare esbuild.
     */
    runAfterProductionCompile: async ({ projectDir, distDir }) => {
      const { buildServiceWorker } = await import("./scripts/build-sw.mjs");
      await buildServiceWorker({
        projectDir,
        distDir,
        basePath: nextConfig.basePath,
        assetPrefix: nextConfig.assetPrefix,
      });
    },
  },
  experimental: {
    serverActions: {
      // L'avatar viaggia in una server action, e il limite di default è 1 MB:
      // senza questo, ogni immagine tra 1 e 2 MB verrebbe rifiutata dal
      // framework PRIMA di entrare in uploadAvatar, che invece ne accetta 2 MB
      // (come il bucket e come la scritta "massimo 2 MB" nella UI).
      // 3 MB e non 2: il limite vale sul body HTTP grezzo, quindi comprende
      // boundary e header del multipart che si aggiungono al file.
      bodySizeLimit: "3mb",
    },
    // Fase 25 — retry automatico (nessun service worker, nessuna cache) di
    // navigazioni, prefetch e Server Action quando la rete cade DURANTE
    // l'uso: complementare al service worker, che copre solo l'apertura a
    // freddo senza rete. Espone `useOffline()` da "next/offline" — usato in
    // components/features/PwaStatus.tsx. Nessun'altra config richiesta.
    useOffline: true,
  },
  // ⚠️ Le rotte che scambiano credenziali NON devono essere memorizzabili.
  //
  // `@supabase/ssr` passa a `setAll` un secondo argomento con le direttive di
  // cache da mettere sulla risposta, e la sua documentazione spiega perché:
  // *"Responses that set auth cookies must not be cached by CDNs or reverse
  // proxies, otherwise one user's session token can be served to a different
  // user."* Il proxy quelle direttive le applica (vedi lib/supabase/proxy.ts).
  //
  // `lib/supabase/server.ts` NON può: dentro un Server Component `cookies()` non
  // ha un canale per gli header di risposta, e in un Route Handler il client
  // viene creato prima che la `Response` esista. Passare il parametro a valle
  // non è quindi una modifica di quel file — è una modifica di ogni handler.
  //
  // Queste sono le rotte che scrivono cookie di sessione fuori dal
  // proxy: /callback (exchangeCodeForSession), /auth/confirm (verifyOtp), /auth/cambio e i
  // due signout. Dichiararle qui copre il buco in un punto solo, e resta valido
  // anche se un domani un handler cambia implementazione.
  async headers() {
    return [
      {
        source: "/:path(callback|signout|auth/signout|auth/cambio|auth/confirm)",
        headers: [
          { key: "Cache-Control", value: "private, no-cache, no-store, must-revalidate, max-age=0" },
          { key: "Pragma", value: "no-cache" },
          { key: "Expires", value: "0" },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost,
        pathname: "/storage/v1/object/public/avatars/**",
      },
      /*
       * ⚠️ Le RICEVUTE (Fase 22) non stanno qui, e vale scritto perché — o la
       * prossima persona aggiunge una riga per `/storage/v1/object/sign/receipts/**`
       * convinta che serva.
       *
       * Le loro miniature usano `next/image` con `unoptimized`, e in quel caso
       * `remotePatterns` **non viene mai consultato**: verificato nel sorgente di
       * Next, `generateImgAttrs` esce prima di chiamare il loader
       * (`shared/lib/get-img-props.js`) e il controllo sull'host vive dentro il
       * loader (`shared/lib/image-loader.js`). Una riga qui sarebbe stata
       * configurazione morta che *sembra* una difesa.
       *
       * ⚠️ E `unoptimized` è deliberato, non una scorciatoia: l'URL di una
       * ricevuta è una FIRMA a scadenza, quindi cambia a ogni apertura. Ogni
       * sguardo sarebbe una sorgente nuova per l'ottimizzatore — cache che non
       * colpisce mai e una trasformazione fatturata ogni volta, per un'immagine
       * che l'app ha già ridotto a 1600px lato client prima di caricarla.
       */
    ],
  },
};

// Fase 25 — PWA, con Serwist. Il worker lo genera `compiler.runAfterProductionCompile`
// qui sopra (#233); la registrazione la fa `<SerwistProvider>` in app/layout.tsx,
// senza la quale il worker non si installa in nessun browser, anche se
// `/sw.js` risponde 200 al curl.
//
// ⚠️ Niente `withSerwist` di `@serwist/turbopack` (#233): aggiungeva soltanto
// esbuild a `serverExternalPackages`, per la route che compilava il worker a
// runtime, e la route non c'è più. Il pacchetto resta per `SerwistProvider`.
//
// ⚠️ NON `next-pwa`: quel plugin è webpack-only e Next 16 usa Turbopack di
// default sia per `next dev` sia per `next build` (verificato in
// node_modules/next/dist/docs/.../upgrading/version-16.md) — un plugin
// webpack non si aggancia più alla pipeline.
export default nextConfig;
