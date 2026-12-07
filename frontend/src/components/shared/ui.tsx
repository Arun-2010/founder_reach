import { ArrowUpRight, CircleAlert, ExternalLink, Orbit } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMode, route } from '@/app/workspace'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { Source } from '@/lib/api'

export function Brand() {
  return <Link className="brand" to="/" aria-label="FounderReach home"><span className="brand-mark"><Orbit size={19} strokeWidth={2.7} /></span><span>Founder<span>Reach</span></span></Link>
}

export function AppLink({ to, children, variant = 'default', className, params }: {
  to: string; children: ReactNode; variant?: 'default' | 'outline' | 'ghost' | 'secondary'; className?: string; params?: Record<string, string>;
}) {
  const mode = useMode()
  return <Button asChild variant={variant} className={className}><Link to={route(to, mode, params)}>{children}</Link></Button>
}

export function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <header className="page-title"><div><h1>{title}</h1><p>{description}</p></div>{action}</header>
}

export function Loading({ label = 'Loading workspace' }: { label?: string }) {
  return <div className="loading-stack" role="status" aria-label={label}><Skeleton className="h-9 w-56" /><Skeleton className="h-24 w-full" /><Skeleton className="h-36 w-full" /></div>
}

export function Problem({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="problem" role="alert"><CircleAlert size={17} /><span>{error instanceof Error ? error.message : String(error)}</span>{retry && <Button size="sm" variant="outline" onClick={retry}>Retry</Button>}</div>
}

export function Empty({ icon, title, description, action }: { icon: ReactNode; title: string; description: string; action?: ReactNode }) {
  return <div className="empty"><span className="icon-tile">{icon}</span><h3>{title}</h3><p>{description}</p>{action}</div>
}

export function Sources({ items }: { items: Source[] }) {
  return <div className="sources">{items.map(source => <div key={source.url + source.label}><a href={source.url} target="_blank" rel="noopener noreferrer">{source.label} <ExternalLink size={13} /></a><small>Checked {source.checked_at}</small></div>)}</div>
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">{children}<ArrowUpRight size={15} /></a>
}

export function Tags({ values, limit }: { values: string[]; limit?: number }) {
  return <div className="tags">{values.slice(0, limit).map((name, index) => <span key={name + index} className="tag">{name}</span>)}</div>
}

export function ScoreBadge({ score }: { score: number | null }) {
  return <span className={'score-badge ' + (score === null ? 'no-score' : '')}>{score === null ? 'Evidence pending' : Math.round(score) + '% relevance'}</span>
}
