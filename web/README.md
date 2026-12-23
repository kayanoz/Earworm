# Earworm for the web

The full Earworm app as an installable web app (PWA), so iPhone users, and anyone without the Android
build, can use it in the browser. It has the same features as the mobile app and runs the same
transcription models. Everything happens on the device: songs, notes and model output stay in the
browser's storage (IndexedDB), and audio is never uploaded.

- **Transcription in the browser.** The piano model (ByteDance) and Basic Pitch run as TensorFlow Lite
  models through [LiteRT.js](https://ai.google.dev/edge/litert/web), Google's WebAssembly runtime. They run in a Web Worker, so the page
  stays responsive. When the page is cross-origin isolated and the browser supports it, the runtime uses
  several cores.
- **Install it.** On iPhone, open the site in Safari, tap **Share**, then **Add to Home Screen**. On Android
  or desktop Chrome or Edge, use the install button in the app or the browser menu. Once installed, it opens
  full-screen and works offline. The service worker caches the app, the models and the piano samples.

## Develop

```bash
cd web
npm install      # also copies the LiteRT WebAssembly runtime into public/litert
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy on Vercel

1. Import the repository in Vercel.
2. Set **Root Directory** to `web`. The framework preset (Next.js) and build command are detected
   automatically.
3. Deploy.

`next.config.ts` sends the `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` headers. These
enable multi-threaded transcription. It also sets long cache headers for the models and samples.

## Notes and limits

- The pure TypeScript music and transcription code in `src/lib` is a copy of the mobile app's `src/lib`.
  Keep the two in sync.
- Browsers pause background tabs on phones. Keep Earworm open and on screen while a song transcribes. The
  app holds a screen wake lock where the browser allows it.
- Link import works only when the file host allows cross-site downloads (CORS). Otherwise, download the
  file first and use **Choose files**.
- Daily practice reminders need scheduled notifications, which the web platform doesn't offer, so they
  exist only in the mobile app.
