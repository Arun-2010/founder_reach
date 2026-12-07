import { Database, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useMode, useRefresh, useResource } from '@/app/workspace'
import { AppLink, Loading, PageTitle, Problem } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { api, write, type Settings as SettingsData } from '@/lib/api'

const aiState = { ready: 'Ready', disabled: 'Disabled · template fallback', offline: 'Offline · template fallback', model_missing: 'Model missing · template fallback' }

export function Settings() {
  const query = useResource<SettingsData>('/settings')
  const mode = useMode()
  const refresh = useRefresh()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  if (query.isPending) return <Loading />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const data = query.data
  async function reset() {
    setBusy(true)
    try {
      await api(mode, '/settings/reset-demo', write('POST'))
      await refresh()
      setConfirm(false)
      toast.success('Demo workspace reset')
    } catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
  }
  return <>
    <PageTitle title="Settings" description="Manage your workspace, local AI, and test inbox." action={<Button variant="outline" onClick={() => void query.refetch()} disabled={query.isFetching}>Refresh status</Button>} />
    <div className="settings-grid">
      <Card className="panel settings-card"><span className="icon-tile"><Database size={20} /></span><h2>Workspace data</h2><p>{data.data_source} · {data.founders} founder{data.founders === 1 ? '' : 's'}</p>
        {mode === 'demo' ? <Button variant="outline" onClick={() => setConfirm(true)}>Reset demo</Button> : <p>Import curated records with the CSV command in the README.</p>}
      </Card>
      <Card className="panel settings-card"><span className="icon-tile"><Sparkles size={20} /></span><h2>Local AI</h2><p><strong>{aiState[data.ollama_status]}</strong></p><p>Model: <code>{data.ollama_model}</code></p>
        {data.ollama_status !== 'ready' && <p>Start Ollama and run <code>ollama pull {data.ollama_model}</code>, then refresh status.</p>}
      </Card>
      <Card className="panel settings-card"><span className="icon-tile"><Mail size={20} /></span><h2>Test email</h2><p>Transport: {data.mail_mode}</p>
        {data.mail_ready ? <p>Configured recipient: <strong>{data.test_recipient}</strong></p> : <p>Configure Mailpit or authorized self-test SMTP in <code>backend/.env</code> and restart the API.</p>}
      </Card>
      <Card className="panel settings-card"><span className="icon-tile"><ShieldCheck size={20} /></span><h2>Privacy</h2><p>Profiles and outreach are stored in local SQLite. Resume files are discarded after extraction. Video pitches store links and metadata.</p><AppLink to="/app/profile" variant="outline">View profile</AppLink></Card>
    </div>
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent><DialogHeader><DialogTitle>Reset the demo workspace?</DialogTitle><DialogDescription>This will remove demo drafts, activity, saved founders, and video pitches, and restore the fictional profile.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button><Button disabled={busy} onClick={() => void reset()}>Reset demo</Button></DialogFooter></DialogContent></Dialog>
  </>
}
