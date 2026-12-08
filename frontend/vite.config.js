import { fileURLToPath, URL } from 'node:url'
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
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
