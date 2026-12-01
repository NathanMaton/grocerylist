import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import './index.css';

const App = React.lazy(() => import('./App'))
const missingAndroidConfig = Capacitor.getPlatform() === 'android' && !import.meta.env.VITE_FIREBASE_API_KEY

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {missingAndroidConfig ? (
      <main className="mx-auto max-w-md p-6">
        <h1 className="mb-4 text-2xl font-bold">Out of Broccoli</h1>
        <p role="alert">This Android build cannot connect to grocery lists because Firebase is not configured.</p>
      </main>
    ) : (
      <React.Suspense fallback={<div>Loading...</div>}>
        <App />
      </React.Suspense>
    )}
  </React.StrictMode>
)