import { Ellipsis, FileText, Mail, Search, Video } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { route, useMode, useRefresh, useResource } from '@/app/workspace'
import { AppLink, Empty, Loading, PageTitle, Problem } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, dateTime, statusLabel, write, type Draft, type Status } from '@/lib/api'

const filters: { status: Status | 'all'; label: string }[] = [
  { status: 'all', label: 'All' }, { status: 'draft', label: 'Drafts' }, { status: 'test_sent', label: 'Test sent' },
  { status: 'follow_up', label: 'Follow-up' }, { status: 'replied', label: 'Replied' },
]

function StatusBadge({ status }: { status: Status }) {
  return <span className={'status-pill status-' + status}>{statusLabel[status]}</span>
}

export function Outreach() {
  const mode = useMode()
  const refresh = useRefresh()
  const query = useResource<Draft[]>('/outreach')
  const [params, setParams] = useSearchParams()
  const [status, setStatus] = useState<Status | 'all'>('all')
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState<Draft>()
  const [busy, setBusy] = useState(false)
  if (query.isPending) return <Loading label="Loading outreach" />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const items = query.data
  const shown = items.filter(item => (status === 'all' || item.status === status)
    && (item.founder_name + ' ' + item.company_name).toLowerCase().includes(search.trim().toLowerCase()))
  const detail = items.find(item => item.id === params.get('item'))
  function show(id?: string) {
    const next = new URLSearchParams(params)
    if (id) next.set('item', id); else next.delete('item')
    setParams(next, { replace: true })
  }

  async function change(item: Draft, next: 'follow_up' | 'replied') {
    setBusy(true)
    try { await api(mode, '/outreach/' + item.id + '/status', write('PATCH', { status: next })); await refresh(); toast.success('Manual status updated') }
    catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }

  async function remove() {
    if (!deleting) return
    setBusy(true)
    try { await api(mode, '/outreach/' + deleting.id, write('DELETE')); if (detail?.id === deleting.id) show(); await refresh(); setDeleting(undefined); toast.success('Outreach item deleted') }
    catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }

  return <>
    <PageTitle title="Outreach" description="Track drafts, test sends, and follow-up statuses you record." action={<AppLink to="/app/discover"><Mail size={17} /> Find a founder</AppLink>} />
    <Card className="outreach-card">
      <div className="outreach-tools"><nav className="pill-nav" aria-label="Filter outreach status">{filters.map(filter => <button type="button" key={filter.status} className={status === filter.status ? 'selected' : ''} aria-pressed={status === filter.status} onClick={() => setStatus(filter.status)}>{filter.label} <small>{items.filter(item => filter.status === 'all' || item.status === filter.status).length}</small></button>)}</nav><label className="search-field"><Search size={16} /><Input aria-label="Search outreach" placeholder="Search outreach…" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      {shown.length ? <Table><TableHeader><TableRow><TableHead>Founder</TableHead><TableHead>Company</TableHead><TableHead>Subject</TableHead><TableHead>Status</TableHead><TableHead>Updated</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader><TableBody>
        {shown.map(item => <TableRow key={item.id}><TableCell><button className="table-link" onClick={() => show(item.id)}>{item.founder_name}</button></TableCell><TableCell>{item.company_name}</TableCell><TableCell><span className="subject-cell">{item.video_url_snapshot && <Video size={15} aria-label="Video included" />}{item.subject}</span></TableCell><TableCell><StatusBadge status={item.status} /></TableCell><TableCell>{dateTime(item.updated_at)}</TableCell><TableCell>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={'Actions for ' + item.founder_name}><Ellipsis size={17} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => show(item.id)}>View details</DropdownMenuItem>
            {item.status === 'draft' && <DropdownMenuItem asChild><Link to={route('/app/compose/' + item.founder_id, mode, { draft: item.id })}>Edit draft</Link></DropdownMenuItem>}
            <DropdownMenuItem disabled={busy} onSelect={() => void change(item, 'follow_up')}>Mark follow-up manually</DropdownMenuItem>
            <DropdownMenuItem disabled={busy} onSelect={() => void change(item, 'replied')}>Mark replied manually</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDeleting(item)}>Delete</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu>
        </TableCell></TableRow>)}
      </TableBody></Table> : <Empty icon={<FileText size={21} />} title={items.length ? 'No activity matches these filters' : 'No outreach yet'} description={items.length ? 'Try another status or search.' : 'Discover a founder and save your first email draft.'} action={!items.length && <AppLink to="/app/discover">Discover founders</AppLink>} />}
    </Card>
    <Sheet open={!!detail} onOpenChange={open => { if (!open) show() }}><SheetContent className="outreach-sheet"><SheetHeader><SheetTitle>{detail?.subject || 'Outreach details'}</SheetTitle><SheetDescription>{detail?.founder_name} · {detail?.company_name}</SheetDescription></SheetHeader>
      {detail && <div className="sheet-body"><StatusBadge status={detail.status} /><p>Updated {dateTime(detail.updated_at)}</p><pre>{detail.body}</pre>{detail.video_url_snapshot && <p><Video size={15} /> Video link included in the email snapshot</p>}
        <h3>Test-send audit</h3>{detail.attempts.length ? <ul className="audit-list">{detail.attempts.map(attempt => <li key={attempt.id}><strong>{attempt.outcome === 'captured' ? 'Captured in local test inbox' : attempt.outcome === 'accepted' ? 'Accepted by self-test SMTP' : attempt.outcome}</strong><p>{attempt.actual_recipient} · {dateTime(attempt.created_at)}</p>{attempt.sanitized_error && <p>{attempt.sanitized_error}</p>}</li>)}</ul> : <p>No test-send attempts recorded.</p>}
        {detail.status === 'draft' && <AppLink to={'/app/compose/' + detail.founder_id} params={{ draft: detail.id }}>Edit draft</AppLink>}
      </div>}
    </SheetContent></Sheet>
    <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(undefined) }}><DialogContent><DialogHeader><DialogTitle>Delete this outreach item?</DialogTitle><DialogDescription>This removes the saved email and its test-send history from this workspace.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleting(undefined)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => void remove()}>Delete outreach</Button></DialogFooter></DialogContent></Dialog>
  </>
}
