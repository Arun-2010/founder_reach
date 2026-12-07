import { ExternalLink, Pencil, Plus, Trash2, Video as VideoIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useMode, useRefresh, useResource } from '@/app/workspace'
import { Empty, Loading, Problem } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, write, type Profile, type Video, type VideoInput } from '@/lib/api'

const initial: VideoInput = { title: '', type: 'project_demo', project_id: null, url: '', duration_seconds: null }

export function VideoCard({ video, actions, project }: { video: Video; actions?: React.ReactNode; project?: string }) {
  return <div className="video-card">
    <span className="icon-tile"><VideoIcon size={19} /></span>
    <div><strong>{video.title}</strong><small>{video.type === 'intro' ? 'Personal introduction' : 'Project walkthrough'} · {new URL(video.url).hostname}{video.duration_seconds ? ' · ' + video.duration_seconds + ' sec' : ''}</small>{project && <small>Project: {project}</small>}
      <a className="text-link" href={video.url} target="_blank" rel="noopener noreferrer">Open video <ExternalLink size={13} /></a></div>
    {actions && <div className="video-actions">{actions}</div>}
  </div>
}

export function VideoDialog({ open, setOpen, profile, current, onSaved }: { open: boolean; setOpen: (open: boolean) => void; profile: Profile; current?: Video; onSaved?: (video: Video) => void }) {
  const editable: VideoInput = current ? { title: current.title, type: current.type, project_id: current.project_id, url: current.url, duration_seconds: current.duration_seconds } : initial
  return <Dialog open={open} onOpenChange={setOpen}><DialogContent>
    <DialogHeader><DialogTitle>{current ? 'Edit video pitch' : 'Add video pitch'}</DialogTitle><DialogDescription>Share a hosted link you control. Check that recipients can open it and that it contains no confidential material.</DialogDescription></DialogHeader>
    {open && <VideoForm key={current?.id || 'new'} editable={editable} profile={profile} currentId={current?.id} onSaved={video => { onSaved?.(video); setOpen(false) }} onCancel={() => setOpen(false)} />}
  </DialogContent></Dialog>
}

function VideoForm({ editable, profile, currentId, onSaved, onCancel }: { editable: VideoInput; profile: Profile; currentId?: string; onSaved: (video: Video) => void; onCancel: () => void }) {
  const mode = useMode()
  const refresh = useRefresh()
  const [value, setValue] = useState(editable)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  return <form className="form-stack" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError(null)
    try {
      const video = await api<Video>(mode, currentId ? '/videos/' + currentId : '/videos', write(currentId ? 'PATCH' : 'POST', value))
      await refresh()
      onSaved(video)
      toast.success(currentId ? 'Video updated' : 'Video added')
    } catch (failure) { setError(failure) } finally { setBusy(false) }
  }}>
    <label className="field-label">Title<Input value={value.title} maxLength={160} required onChange={event => setValue({ ...value, title: event.target.value })} /></label>
    <label className="field-label">Video type<select value={value.type} onChange={event => setValue({ ...value, type: event.target.value as VideoInput['type'] })}><option value="intro">Personal introduction · 30–60 sec</option><option value="project_demo">Project walkthrough · 60–120 sec</option></select></label>
    <label className="field-label">HTTPS URL<Input type="url" required value={value.url} placeholder="https://" onChange={event => setValue({ ...value, url: event.target.value })} /></label>
    <div className="field-grid">
      <label className="field-label">Related project<select value={value.project_id || ''} onChange={event => setValue({ ...value, project_id: event.target.value || null })}><option value="">None</option>{profile.projects.map(project => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
      <label className="field-label">Duration (optional, sec)<Input type="number" min={1} max={7200} value={value.duration_seconds ?? ''} onChange={event => setValue({ ...value, duration_seconds: event.target.value ? Number(event.target.value) : null })} /></label>
    </div>
    {error != null && <Problem error={error} />}
    <DialogFooter><Button type="button" variant="outline" onClick={onCancel}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save video'}</Button></DialogFooter>
  </form>
}

export function VideoTab({ profile }: { profile: Profile }) {
  const query = useResource<Video[]>('/videos')
  const [dialog, setDialog] = useState(false)
  const [editing, setEditing] = useState<Video>()
  const [deleting, setDeleting] = useState<Video>()
  const [busy, setBusy] = useState(false)
  const mode = useMode()
  const refresh = useRefresh()
  if (query.isPending) return <Loading label="Loading video pitches" />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  return <Card className="panel video-panel">
    <div className="panel-heading"><div><h2>Show founders what you can build</h2><p>Add a video link to include in an email when it’s relevant.</p></div><Button onClick={() => { setEditing(undefined); setDialog(true) }}><Plus size={16} /> Add video</Button></div>
    {query.data.length ? <div className="video-list">{query.data.map(video => <VideoCard key={video.id} video={video} project={profile.projects.find(project => project.id === video.project_id)?.title} actions={<><Button variant="ghost" size="icon" aria-label={'Edit ' + video.title} onClick={() => { setEditing(video); setDialog(true) }}><Pencil size={16} /></Button><Button variant="ghost" size="icon" aria-label={'Delete ' + video.title} onClick={() => setDeleting(video)}><Trash2 size={16} /></Button></>} />)}</div>
      : <Empty icon={<VideoIcon size={20} />} title="No video pitches yet" description="Start with a 30–60 second introduction or a 60–120 second project walkthrough. Recipients may share unlisted links." />}
    <VideoDialog open={dialog} setOpen={setDialog} profile={profile} current={editing} />
    <Dialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(undefined) }}><DialogContent><DialogHeader><DialogTitle>Delete this video?</DialogTitle><DialogDescription>Saved emails keep their original link. Edit any drafts where you want to remove it.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleting(undefined)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={async () => {
      if (!deleting) return
      setBusy(true)
      try { await api(mode, '/videos/' + deleting.id, write('DELETE')); await refresh(); setDeleting(undefined); toast.success('Video deleted') }
      catch (error) { toast.error((error as Error).message) } finally { setBusy(false) }
    }}>Delete video</Button></DialogFooter></DialogContent></Dialog>
  </Card>
}
