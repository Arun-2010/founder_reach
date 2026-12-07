import { Bookmark, Compass, LayoutDashboard, Mail, Menu, Settings2, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Brand } from '@/components/shared/ui'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { route, useMode, useResource } from '@/app/workspace'
import { initials, type Profile } from '@/lib/api'

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, to: '/app' },
  { label: 'My Profile', icon: UserRound, to: '/app/profile' },
  { label: 'Discover', icon: Compass, to: '/app/discover' },
  { label: 'Saved Founders', icon: Bookmark, to: '/app/saved' },
  { label: 'Outreach', icon: Mail, to: '/app/outreach' },
]

function Sidebar({ close }: { close?: () => void }) {
  const mode = useMode()
  const { data: profile } = useResource<Profile>('/profile')
  return <div className="sidebar-inner">
    <Brand />
    <nav className="main-nav" aria-label="Workspace">
      <p className="nav-label">Workspace</p>
      {navigation.map(({ label, icon: Icon, to }) => <NavLink className="nav-item" key={to} to={route(to, mode)} end={to === '/app'} onClick={close}><Icon size={18} /><span>{label}</span></NavLink>)}
    </nav>
    <div className="sidebar-footer">
      <NavLink className="nav-item" to={route('/app/settings', mode)} onClick={close}><Settings2 size={18} />Settings</NavLink>
      <Link className="sidebar-profile" to={route('/app/profile', mode)} onClick={close}>
        <Avatar><AvatarFallback>{initials(profile?.name || '')}</AvatarFallback></Avatar>
        <span><strong>{profile?.name || 'Your profile'}</strong><small>{mode === 'demo' ? 'Demo workspace' : 'Local workspace'}</small></span>
      </Link>
    </div>
  </div>
}

export function AppLayout() {
  const [open, setOpen] = useState(false)
  const mode = useMode()
  const { pathname } = useLocation()
  return <div className="workspace-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="desktop-sidebar"><Sidebar /></aside>
    <div className="workspace-body">
      <div className="workspace-bar">
        <div className="mobile-nav">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><Button variant="ghost" size="icon" aria-label="Open navigation"><Menu size={20} /></Button></SheetTrigger>
            <SheetContent side="left" className="mobile-sheet"><SheetTitle className="sr-only">Workspace navigation</SheetTitle><Sidebar close={() => setOpen(false)} /></SheetContent>
          </Sheet>
          <Brand />
        </div>
        <span className="workspace-indicator"><span />{mode === 'demo' ? 'Demo workspace' : 'Local workspace'}</span>
        <Link className="mode-link" to={route(pathname.startsWith('/app/founders') || pathname.startsWith('/app/compose') ? '/app' : pathname, mode === 'demo' ? 'local' : 'demo')}>
          {mode === 'demo' ? 'Open local workspace' : 'Try demo'}
        </Link>
      </div>
      <main className="workspace-main" id="main-content" key={mode}><Outlet /></main>
    </div>
  </div>
}
