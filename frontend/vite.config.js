import { fileURLToPath, URL } from 'node:url'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const firebase = {
  apiKey: process.env.VITE_FIREBASE_API_KEY || '',
  authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.VITE_FIREBASE_PROJECT_ID || '',
  messagingSenderId: process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.VITE_FIREBASE_APP_ID || '',
}

// https://vite.dev/config/
const workerConfig = {
  __FIREBASE_API_KEY__: firebase.apiKey,
  __FIREBASE_AUTH_DOMAIN__: firebase.authDomain,
  __FIREBASE_PROJECT_ID__: firebase.projectId,
  __FIREBASE_MESSAGING_SENDER_ID__: firebase.messagingSenderId,
  __FIREBASE_APP_ID__: firebase.appId,
}
function firebaseWorkerPlugin() {
  const workerPath = resolve(process.cwd(), 'public/firebase-messaging-sw.js')
  const transformWorker = (source) => Object.entries(workerConfig).reduce((text, [key, value]) => text.replaceAll(key, JSON.stringify(value)), source)
  return {
    name: 'nivasa-firebase-worker-config',
    configureServer(server) {
      server.middlewares.use('/firebase-messaging-sw.js', async (_req, res) => {
        try { res.setHeader('Content-Type', 'application/javascript'); res.end(transformWorker(await readFile(workerPath, 'utf8'))) }
        catch { res.statusCode = 500; res.end('Unable to load Firebase messaging worker') }
      })
    },
    async closeBundle() {
      const output = resolve(process.cwd(), 'dist/firebase-messaging-sw.js')
      try { await writeFile(output, transformWorker(await readFile(output, 'utf8'))) } catch (error) { if (error.code !== 'ENOENT') throw error }
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), firebaseWorkerPlugin()],
  define: {
    __FIREBASE_API_KEY__: JSON.stringify(firebase.apiKey),
    __FIREBASE_AUTH_DOMAIN__: JSON.stringify(firebase.authDomain),
    __FIREBASE_PROJECT_ID__: JSON.stringify(firebase.projectId),
    __FIREBASE_MESSAGING_SENDER_ID__: JSON.stringify(firebase.messagingSenderId),
    __FIREBASE_APP_ID__: JSON.stringify(firebase.appId),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
