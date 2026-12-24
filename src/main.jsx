/* eslint-disable react-refresh/only-export-components */
import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './installPrompt.js'
import { AppErrorBoundary, AppLoadingScreen, RuntimeNotices } from './AppRuntime.jsx'
import { claimDeployRecovery } from './deployRecovery.js'
import { resolveEntryRoute } from './app/entryRoute'

let recoveringDeploy = false

window.addEventListener('vite:preloadError', event => {
  if (recoveringDeploy) { event.preventDefault(); return }
  const refreshedUrl = claimDeployRecovery({
    url: window.location.href,
    buildId: import.meta.env.VITE_COMUNICA_BUILD_ID || 'development',
    getStorage: () => window.sessionStorage,
  })
  if (!refreshedUrl) return // Let the error boundary offer a manual retry.
  event.preventDefault()
  recoveringDeploy = true
  window.location.replace(refreshedUrl)
})

const entryLoaders = {
  delivery: () => import('./Delivery.jsx'),
  freeTools: () => import('./FreeTools.jsx'),
  survey: () => import('./PublicSurvey.jsx'),
  conversation: () => import('./GuestConversation.jsx'),
  purchaseQuote: () => import('./PublicPurchaseQuote.jsx'),
  privacy: () => import('./Privacy.jsx'),
  careers: () => import('./Careers.jsx'),
  whistleblowing: () => import('./PublicWhistleblowing.jsx'),
  app: () => import('./App.jsx'),
}
const Root = lazy(entryLoaders[resolveEntryRoute(window.location.pathname, window.location.search)])

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <a className="skip-link" href="#main-content">Ir para o conteúdo principal</a>
      <RuntimeNotices />
      <Suspense fallback={<AppLoadingScreen />}><Root /></Suspense>
    </AppErrorBoundary>
  </StrictMode>,
)

