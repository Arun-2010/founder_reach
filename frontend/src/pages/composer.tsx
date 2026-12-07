import { ArrowLeft, ArrowUpRight, Check, ChevronDown, Eye, FileText, Mail, Plus, Send, Sparkles, Video as VideoIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { route, useMode, useRefresh, useResource } from '@/app/workspace'
import { AppLink, Loading, PageTitle, Problem, Sources } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { VideoCard, VideoDialog } from '@/features/profile/videos'
import { insertVideo, isCurrent, removeVideoLine, testSubject, videoLinks } from '@/features/outreach/editor'
import { QualityCard } from '@/features/outreach/quality'
import { api, write, type Draft, type Founder, type Generation, type Profile, type Quality, type Sent, type Settings, type Video } from '@/lib/api'

const traceLabels: Record<string, string> = { prepare_context: 'Context loaded', select_evidence: 'Evidence selected', compose_draft: 'Draft composed', insert_video: 'Video link handled', validate_draft: 'Checks completed', repair_draft: 'Conservative repair applied', assess_quality: 'Quality assessed', finalize: 'Ready for review', needs_attention: 'Needs attention' }

export function Composer() {
  const id = useParams().id || ''
  const [params] = useSearchParams()
  const draftId = params.get('draft')
  const founder = useResource<Founder>('/founders/' + id)
  const profile = useResource<Profile>('/profile')
  const videos = useResource<Video[]>('/videos')
  const settings = useResource<Settings>('/settings')
  const draft = useResource<Draft>('/outreach/' + (draftId || ''), !!draftId)
  const error = founder.error || profile.error || videos.error || (draftId && draft.error)
  if (error) return <Problem error={error} retry={() => { void founder.refetch(); void profile.refetch(); void videos.refetch(); if (draftId) void draft.refetch() }} />
  if (!founder.data || !profile.data || !videos.data || (draftId && !draft.data)) return <Loading label="Loading composer" />
  if (draft.data && (draft.data.founder_id !== id || draft.data.status !== 'draft')) return <Problem error="This item cannot be edited in this composer." />
  return <ComposerForm key={id + ':' + (draftId || 'new')} founder={founder.data} profile={profile.data} videos={videos.data} settings={settings.data} settingsError={settings.error} reloadSettings={() => void settings.refetch()} draft={draftId ? draft.data : undefined} />
}

function ComposerForm({ founder, profile, videos, settings, settingsError, reloadSettings, draft }: { founder: Founder; profile: Profile; videos: Video[]; settings?: Settings; settingsError: Error | null; reloadSettings: () => void; draft?: Draft }) {
  const mode = useMode()
  const refresh = useRefresh()
  const navigate = useNavigate()
  const [subject, setSubject] = useState(draft?.subject || '')
  const [body, setBody] = useState(draft?.body || '')
  const [activeDraftId, setActiveDraftId] = useState(draft?.id)
  const [videoId, setVideoId] = useState<string | null>(draft?.video_id ?? null)
  const [include, setInclude] = useState(!!draft?.video_id)
  const [strategy, setStrategy] = useState(draft?.generation_metadata.template_type || 'auto')
  const [quality, setQuality] = useState<Quality | null>(draft?.generation_metadata.quality_report || null)
  const [generation, setGeneration] = useState<Partial<Generation> | null>(draft?.generation_metadata || null)
  const [stale, setStale] = useState(!!draft && !draft.generation_metadata.quality_report)
  const [edited, setEdited] = useState(Boolean(draft?.generation_metadata.user_edited))
  const [busy, setBusy] = useState<'generate' | 'quality' | 'save' | 'send' | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [videoDialog, setVideoDialog] = useState(false)
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [preview, setPreview] = useState<'preview' | 'send' | null>(null)
  const version = useRef(0)
  const sendKey = useRef<string | null>(null)
  const saving = useRef(false)
  const selected = include ? videos.find(video => video.id === videoId) : undefined
  const currentVideo = selected?.id || null
  const project = profile.projects.find(project => project.id === founder.match.project_id)
  const suggestedVideo = videos.find(video => video.project_id && video.project_id === project?.id)
  const hasContent = Boolean(body.trim() && subject.trim())
  const validVideo = !include || !!(selected && videoLinks(body, selected.url) === 1)
  const allowed = hasContent && validVideo && (generation?.outcome !== 'needs_attention' || edited)
  const blockedAttempt = draft?.attempts.find(attempt => attempt.outcome === 'pending' || attempt.outcome === 'unknown')
  const canSave = allowed && !blockedAttempt
  const frozen = busy === 'save' || busy === 'send'
  const context = JSON.stringify([profile, founder.match, founder.startup, selected?.updated_at])
  const previous = useRef(context)

  function invalidate() {
    version.current += 1
    setStale(true)
    setEdited(true)
    setError(null)
  }

  useEffect(() => {
    if (previous.current !== context) {
      previous.current = context
      version.current += 1
      setStale(true)
    }
  }, [context])

  function selectVideo(next: string | null, enable: boolean) {
    if (selected && (!enable || next !== selected.id)) setBody(removeVideoLine(body, selected.url))
    setInclude(enable)
    setVideoId(next)
    invalidate()
  }

  async function generateDraft() {
    setConfirmRegenerate(false); setError(null); setBusy('generate')
    const snapshot = version.current
    try {
      const result = await api<Generation>(mode, '/email/generate', write('POST', { founder_id: founder.id, template_type: strategy, video_id: currentVideo }))
      if (!isCurrent(snapshot, version.current)) return
      setSubject(result.subject); setBody(result.body); setGeneration(result); setQuality(result.quality_report)
      setStale(false); setEdited(false)
    } catch (failure) { if (isCurrent(snapshot, version.current)) setError(failure) } finally { setBusy(null) }
  }

  async function recheck() {
    setError(null); setBusy('quality')
    const snapshot = version.current
    try {
      const report = await api<Quality>(mode, '/email/quality', write('POST', { founder_id: founder.id, draft_id: activeDraftId, subject, body, video_id: currentVideo }))
      if (isCurrent(snapshot, version.current)) { setQuality(report); setStale(false) }
    } catch (failure) { if (isCurrent(snapshot, version.current)) { setStale(true); setError(failure) } } finally { setBusy(null) }
  }

  async function persist() {
    const fields = { subject, body, video_id: currentVideo }
    const stored = await api<Draft>(mode, activeDraftId ? '/outreach/' + activeDraftId : '/outreach',
      write(activeDraftId ? 'PATCH' : 'POST', activeDraftId ? fields : { ...fields, founder_id: founder.id }))
    setActiveDraftId(stored.id)
    return stored
  }

  async function save() {
    if (saving.current) return
    saving.current = true; setError(null); setBusy('save')
    try {
      const item = await persist()
      await refresh()
      navigate(route('/app/compose/' + founder.id, mode, { draft: item.id }), { replace: true })
      toast.success('Draft saved')
    } catch (failure) { setError(failure) } finally { setBusy(null); saving.current = false }
  }

  async function send() {
    if (saving.current || !settings?.mail_ready || !canSave) return
    saving.current = true; setError(null); setBusy('send')
    try {
      // If a response was lost, retry the same send key without overwriting the saved snapshot.
      let ident = activeDraftId
      if (!sendKey.current || !ident) {
        ident = (await persist()).id
        sendKey.current = crypto.randomUUID()
      }
      const result = await api<Sent>(mode, '/outreach/' + ident + '/test-send', write('POST', { idempotency_key: sendKey.current }))
      setPreview(null)
      await refresh()
      if (result.outcome === 'captured' || result.outcome === 'accepted') {
        toast.success(result.outcome === 'captured' ? 'Captured in local test inbox' : 'Accepted by your self-test SMTP server')
        navigate(route('/app/outreach', mode, { item: ident }))
        return
      }
      if (result.outcome === 'failed') sendKey.current = null
      navigate(route('/app/compose/' + founder.id, mode, { draft: ident }), { replace: true })
      toast.error(result.detail || 'The send result is uncertain. Check the test inbox before retrying.')
    } catch (failure) {
      setError(failure)
      if (activeDraftId && !sendKey.current) await refresh()
    } finally { setBusy(null); saving.current = false }
  }

  return <>
    <Link className="back-link" to={route(draft ? '/app/outreach' : '/app/founders/' + founder.id, mode)}><ArrowLeft size={15} /> {draft ? 'Back to outreach' : 'Back to founder'}</Link>
    <PageTitle title="Compose Personalized Email" description="Review the evidence, personalize your message, and preview the test send." />
    {!profile.name && <div className="notice notice-action"><span>Confirm your profile before generating a personalized email.</span><AppLink to="/onboarding" variant="outline">Set up profile</AppLink></div>}
    {blockedAttempt && <Problem error="This draft has a pending or uncertain test send. Check the test inbox before taking further action." />}
    <div className="composer-grid">
      <div className="composer-main">
        <Card className="panel editor-panel">
          <div className="recipient-row"><span className="icon-tile"><Mail size={17} /></span><div><small>Intended founder</small><strong>{founder.name} · {founder.startup.name}</strong><span>{founder.contact.email || 'No sourced email available'}</span></div></div>
          <div className="template-row"><label className="field-label">Personalization strategy<select value={strategy} onChange={event => setStrategy(event.target.value)} disabled={frozen || busy === 'generate'}><option value="auto">Choose based on evidence</option><option value="project_alignment">Project alignment</option><option value="skills_alignment">Skills alignment</option><option value="industry_interest">Industry interest</option><option value="shared_background">Shared background</option><option value="neutral">Company interest</option></select></label><Button variant="outline" disabled={!!busy || !profile.name || (include && !selected)} onClick={() => { if ((body || subject) && edited) setConfirmRegenerate(true); else void generateDraft() }}><Sparkles size={16} /> {busy === 'generate' ? 'Generating…' : generation || body ? 'Regenerate' : 'Generate'}</Button></div>
          {busy === 'generate' && <div className="generation-loading" role="status" aria-label="Generating email"><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-full" /></div>}
          <label className="field-label">Subject<Input value={subject} onChange={event => { setSubject(event.target.value); invalidate() }} disabled={frozen} placeholder="Write a short, specific subject" maxLength={180} /></label>
          <label className="field-label">Email body<Textarea className="email-body" value={body} onChange={event => { setBody(event.target.value); invalidate() }} disabled={frozen} placeholder="Write an email or generate a first draft." rows={12} maxLength={8000} /></label>
          <QualityCard report={quality} stale={stale} loading={busy === 'quality'} disabled={!hasContent || !!busy} recheck={() => void recheck()} />
          {generation?.warnings?.map(warning => <p className="notice" key={warning}>{warning}</p>)}
          {include && !validVideo && <p className="notice">Choose a video and insert its link exactly once before saving.</p>}
          {error != null && <Problem error={error} />}
          {settingsError && <Problem error={settingsError} retry={reloadSettings} />}
          <div className="editor-actions"><Button variant="outline" disabled={!canSave || !!busy || !!sendKey.current} onClick={() => void save()}><FileText size={16} /> {busy === 'save' ? 'Saving…' : 'Save draft'}</Button><Button variant="outline" disabled={!hasContent || frozen} onClick={() => setPreview('preview')}><Eye size={16} /> Preview</Button><Button disabled={!canSave || !!busy} onClick={() => { setError(null); setPreview('send') }}><Send size={16} /> Send test</Button></div>
        </Card>
        {generation?.trace?.length ? <Card className="panel trace-panel"><details><summary>Personalization details <ChevronDown size={16} /></summary><p>{generation.engine_used === 'ollama' ? 'Local AI' : 'Template'}{generation.repair_count ? ' · One repair' : ''}{edited ? ' · Draft edited after generation' : ''}</p>{generation.fallback_reason && <p>{generation.fallback_reason}</p>}<ol>{generation.trace.map((entry, index) => <li key={index}><span>{traceLabels[entry.step] || entry.step}</span><small>{entry.outcome.replaceAll('_', ' ')}</small></li>)}</ol></details></Card> : null}
      </div>
      <aside className="composer-aside">
        <Card className="panel"><div className="panel-heading"><h2><Sparkles size={17} /> Match evidence</h2></div>
          <p><strong>{founder.startup.name}</strong></p><p>{founder.startup.description || 'Company product details are pending research.'}</p>
          <Sources items={founder.startup.source_urls} />
          <ul className="reason-list">{founder.match.reasons.slice(0, 3).map(reason => <li key={reason}><Check size={15} />{reason}</li>)}</ul>
          {project && <div className="project-focus"><small>Selected project</small><strong>{project.title}</strong><p>{project.description}</p></div>}
          <AppLink to={'/app/founders/' + founder.id} variant="ghost">View founder profile <ArrowUpRight size={15} /></AppLink>
        </Card>
        <Card className="panel"><div className="panel-heading"><h2><VideoIcon size={17} /> Video pitch</h2></div>
          <div className="section-line"><label htmlFor="include-video">Include a video</label><Switch id="include-video" disabled={frozen} checked={include} onCheckedChange={value => selectVideo(value ? (videoId || suggestedVideo?.id || videos[0]?.id || null) : null, value)} /></div>
          {include ? <>
            <label className="field-label">Select video<select value={videoId || ''} disabled={frozen} onChange={event => selectVideo(event.target.value || null, true)}><option value="">Choose a video</option>{videos.map(video => <option value={video.id} key={video.id}>{video.title}{video.id === suggestedVideo?.id ? ' · related project' : ''}</option>)}</select></label>
            {selected && <><VideoCard video={selected} project={profile.projects.find(item => item.id === selected.project_id)?.title} /><Button variant="outline" disabled={frozen || videoLinks(body, selected.url) > 0} onClick={() => { setBody(insertVideo(body, selected)); invalidate() }}>Insert video link</Button></>}
            <Button variant="ghost" disabled={frozen} onClick={() => setVideoDialog(true)}><Plus size={15} /> Add video</Button>
            <p>Check that recipients can open the link and that it contains no confidential information. Unlisted links can be shared.</p>
          </> : <p>Share a short introduction or a project walkthrough when it supports your email.</p>}
        </Card>
      </aside>
    </div>
    <VideoDialog open={videoDialog} setOpen={setVideoDialog} profile={profile} onSaved={video => selectVideo(video.id, true)} />
    <Dialog open={confirmRegenerate} onOpenChange={setConfirmRegenerate}><DialogContent><DialogHeader><DialogTitle>Replace your current draft?</DialogTitle><DialogDescription>Regenerating will replace edits to the subject and body.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setConfirmRegenerate(false)}>Keep editing</Button><Button onClick={() => void generateDraft()}>Regenerate draft</Button></DialogFooter></DialogContent></Dialog>
    <Dialog open={!!preview} onOpenChange={open => { if (!open && busy !== 'send') setPreview(null) }}><DialogContent className="wide-dialog">
      <DialogHeader><DialogTitle>{preview === 'send' ? 'Confirm test send' : 'Preview test email'}</DialogTitle><DialogDescription>The only outgoing recipient is your configured test inbox. The founder is listed for reference.</DialogDescription></DialogHeader>
      <div className="preview-mail"><p><strong>Intended founder:</strong> {founder.name}</p><p><strong>Actual test inbox:</strong> {settings?.test_recipient || 'No inbox configured'}</p><p><strong>Subject:</strong> {testSubject(subject)}</p><pre>{body}</pre></div>
      {!settings?.mail_ready && <p className="notice">Enable Mailpit or authorized self-test SMTP in backend/.env and restart the server. You can save your draft now.</p>}
      {error != null && <Problem error={error} />}
      <DialogFooter><Button variant="outline" disabled={busy === 'send'} onClick={() => setPreview(null)}>Back to draft</Button>{preview === 'send' && <Button disabled={!settings?.mail_ready || !!busy || !canSave} onClick={() => void send()}><Send size={16} /> {busy === 'send' ? 'Sending…' : 'Send to test inbox'}</Button>}</DialogFooter>
    </DialogContent></Dialog>
  </>
}
