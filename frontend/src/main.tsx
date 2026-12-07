import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/app/layout'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Landing } from '@/pages/landing'
import { Dashboard } from '@/pages/dashboard'
import { AppLink, Loading, PageTitle } from '@/components/shared/ui'
import '@fontsource-variable/inter'
import './index.css'
import './styles/product.css'

const Discover = lazy(() => import('@/pages/discover').then(({ Discover }) => ({ default: Discover })))
const FounderDetail = lazy(() => import('@/pages/discover').then(({ FounderDetail }) => ({ default: FounderDetail })))
const Onboarding = lazy(() => import('@/pages/profile').then(({ Onboarding }) => ({ default: Onboarding })))
const ProfilePage = lazy(() => import('@/pages/profile').then(({ ProfilePage }) => ({ default: ProfilePage })))
const Composer = lazy(() => import('@/pages/composer').then(({ Composer }) => ({ default: Composer })))
const Outreach = lazy(() => import('@/pages/outreach').then(({ Outreach }) => ({ default: Outreach })))
const Settings = lazy(() => import('@/pages/settings').then(({ Settings }) => ({ default: Settings })))

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10_000, refetchOnWindowFocus: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode><QueryClientProvider client={client}><TooltipProvider><BrowserRouter>
    <Suspense fallback={<div className="wrap not-found"><Loading /></div>}><Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/onboarding" element={<Onboarding />} />
      <Route path="/app" element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="discover" element={<Discover />} />
        <Route path="saved" element={<Discover savedOnly />} />
        <Route path="founders/:id" element={<FounderDetail />} />
        <Route path="compose/:id" element={<Composer />} />
        <Route path="outreach" element={<Outreach />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<main className="wrap not-found"><PageTitle title="Page not found" description="Open your workspace to continue." action={<AppLink to="/app">Dashboard</AppLink>} /></main>} />
    </Routes></Suspense>
    <Toaster richColors position="bottom-right" />
  </BrowserRouter></TooltipProvider></QueryClientProvider></StrictMode>,
)
