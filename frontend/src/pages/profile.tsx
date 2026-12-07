import { ArrowLeft, ArrowRight, Check, Pencil, UploadCloud } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { route, useMode, useRefresh, useResource } from '@/app/workspace'
import { Brand, External, Loading, PageTitle, Problem, Tags } from '@/components/shared/ui'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Preferences, ProfileFields } from '@/features/profile/fields'
import { ResumeInput } from '@/features/profile/resume-input'
import { VideoTab } from '@/features/profile/videos'
import { api, emptyProfile, initials, write, type Profile } from '@/lib/api'

const steps = ['Upload resume', 'Review profile', 'Preferences']

export function Onboarding() {
  const mode = useMode()
  const navigate = useNavigate()
  const refresh = useRefresh()
  const storageKey = 'founderreach-onboarding-' + mode
  const [initial] = useState<{ value?: Profile; step?: number }>(() => {
    try { return JSON.parse(sessionStorage.getItem(storageKey) || '{}') } catch { return {} }
  })
  const [value, setValue] = useState(initial.value || emptyProfile)
  const [step, setStep] = useState(initial.step ?? 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [warnings, setWarnings] = useState<string[]>([])

  useEffect(() => { sessionStorage.setItem(storageKey, JSON.stringify({ value, step })) }, [storageKey, step, value])

  async function save() {
    setBusy(true); setError(null)
    try {
      await api<Profile>(mode, '/profile', write('PUT', value))
      await refresh()
      sessionStorage.removeItem(storageKey)
      navigate(route('/app/discover', mode))
      toast.success('Profile saved')
    } catch (failure) { setError(failure) } finally { setBusy(false) }
  }

  return <div className="onboarding-page">
    <header className="landing-header wrap"><Brand /><Link className="text-link" to={route('/app', mode)}>Open workspace <ArrowRight size={15} /></Link></header>
    <main className="onboarding-main">
      <PageTitle title="Get started" description="Build a profile to find relevant Indian startup founders." />
      <Card className="panel onboard-card">
        <ol className="steps" aria-label="Onboarding progress">{steps.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined} className={index <= step ? 'current' : ''}><span>{index < step ? <Check size={15} /> : index + 1}</span><strong>{label}</strong></li>)}</ol>
        {step === 0 && <ResumeInput key={mode} onParsed={({ draft, warnings }) => {
          setValue(draft)
          setWarnings(warnings)
          setStep(1)
        }} onManual={() => { setWarnings([]); setError(null); setStep(1) }} />}
        {step === 1 && <form className="form-stack" onSubmit={event => { event.preventDefault(); setError(null); setStep(2) }}>
          {warnings.length > 0 && <div className="notice">{warnings.map(warning => <p key={warning}>{warning}</p>)}</div>}
          <ProfileFields value={value} change={setValue} />
          <div className="onboard-actions"><Button type="button" variant="outline" onClick={() => setStep(0)}><ArrowLeft size={16} /> Back</Button><Button>Continue <ArrowRight size={16} /></Button></div>
        </form>}
        {step === 2 && <form className="form-stack" onSubmit={event => { event.preventDefault(); void save() }}>
          <Preferences value={value} change={setValue} />
          <div className="onboard-actions"><Button type="button" variant="outline" onClick={() => { setError(null); setStep(1) }}><ArrowLeft size={16} /> Back</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Discover founders'} <ArrowRight size={16} /></Button></div>
        </form>}
        {error != null && <Problem error={error} />}
      </Card>
    </main>
  </div>
}

function mergeResume(profile: Profile, draft: Profile): Profile {
  const normalize = (text: string) => text.trim().toLowerCase()
  function addMissing<T>(current: T[], incoming: T[], limit: number, key: (value: T) => string) {
    const seen = new Set(current.map(key))
    const merged = [...current]
    for (const item of incoming) {
      const id = key(item)
      if (merged.length >= limit) break
      if (seen.has(id)) continue
      seen.add(id)
      merged.push(item)
    }
    return merged
  }
  return {
    ...profile,
    name: draft.name || profile.name,
    email: draft.email ?? profile.email,
    summary: draft.summary || profile.summary,
    skills: addMissing(profile.skills, draft.skills, 60, normalize),
    education: addMissing(profile.education, draft.education, 30, normalize),
    experience: addMissing(profile.experience, draft.experience, 30, normalize),
    interests: addMissing(profile.interests, draft.interests, 30, normalize),
    projects: addMissing(profile.projects, draft.projects, 25, project => normalize(project.title)),
  }
}

export function ProfilePage() {
  const query = useResource<Profile>('/profile')
  const [params, setParams] = useSearchParams()
  const [editing, setEditing] = useState<{ value: Profile; warnings?: string[] }>()
  const importing = params.get('import') === 'resume'

  function setResumeImport(open: boolean) {
    setParams(previous => {
      const next = new URLSearchParams(previous)
      if (open) next.set('import', 'resume')
      else next.delete('import')
      return next
    }, { replace: true })
  }

  function closeEditor() {
    setEditing(undefined)
    setError(null)
    if (importing) setResumeImport(false)
  }

  const mode = useMode()
  const refresh = useRefresh()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (query.isPending) return <Loading />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const profile = query.data
  return <>
    <PageTitle title="My Profile" description="Keep the skills, projects, and preferences behind your founder matches up to date." action={
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setResumeImport(true)}><UploadCloud size={16} /> Import resume</Button>
        <Button variant="outline" onClick={() => { setEditing({ value: profile }); setError(null) }}><Pencil size={16} /> Edit profile</Button>
      </div>
    } />
    <Card className="panel profile-hero"><Avatar><AvatarFallback>{initials(profile.name)}</AvatarFallback></Avatar><div><h2>{profile.name || 'Your profile'}</h2><p>{[...profile.preferred_roles, ...profile.preferred_locations].join(' · ') || 'Add your target roles and locations'}</p><Tags values={profile.skills} limit={6} /></div></Card>
    <Tabs value={params.get('tab') || 'overview'} onValueChange={tab => setParams(prev => { const next = new URLSearchParams(prev); next.set('tab', tab); return next })} className="content-tabs">
      <TabsList aria-label="Profile sections"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="skills">Skills</TabsTrigger><TabsTrigger value="projects">Projects</TabsTrigger><TabsTrigger value="education">Education & Experience</TabsTrigger><TabsTrigger value="videos">Video pitches</TabsTrigger></TabsList>
      <TabsContent value="overview"><Card className="panel"><h2>About me</h2><p className="preserve-lines">{profile.summary || 'Add a short summary to introduce yourself.'}</p><div className="field-grid profile-facts">{[['Target roles', profile.preferred_roles], ['Preferred locations', profile.preferred_locations], ['Industries', profile.preferred_industries], ['Interests', profile.interests]].map(([label, values]) => <div key={String(label)}><h3>{label}</h3>{(values as string[]).length ? <Tags values={values as string[]} /> : <p>None added</p>}</div>)}</div></Card></TabsContent>
      <TabsContent value="skills"><Card className="panel"><h2>Skills</h2>{profile.skills.length ? <Tags values={profile.skills} /> : <p>Add the skills you can discuss with a founder.</p>}</Card></TabsContent>
      <TabsContent value="projects"><Card className="panel"><h2>Projects</h2>{profile.projects.length ? profile.projects.map(project => <div className="detail-row" key={project.id}><h3>{project.title}</h3><p>{project.description}</p><Tags values={project.tags} />{project.url && <External href={project.url}>Open project</External>}</div>) : <p>Add projects that show what you’ve built.</p>}</Card></TabsContent>
      <TabsContent value="education"><Card className="panel"><h2>Education</h2>{profile.education.length ? <ul>{profile.education.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>No education added.</p>}<h2>Experience</h2>{profile.experience.length ? <ul>{profile.experience.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>No experience added.</p>}</Card></TabsContent>
      <TabsContent value="videos"><VideoTab profile={profile} /></TabsContent>
    </Tabs>
    <Dialog open={importing || !!editing} onOpenChange={open => { if (!open && !busy) closeEditor() }}>
      <DialogContent className="wide-dialog max-h-[90dvh] overflow-y-auto" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{editing?.warnings ? 'Review extracted profile' : editing ? 'Edit profile' : 'Import resume'}</DialogTitle>
          <DialogDescription>{editing
            ? 'Confirm the information you want to use for matching and outreach.'
            : 'Upload a text PDF or paste your resume to extract details into a reviewable draft.'}</DialogDescription>
        </DialogHeader>
        {editing ? <form className="form-stack" onSubmit={async event => {
          event.preventDefault()
          if (busy) return
          setBusy(true)
          setError(null)
          try {
            await api(mode, '/profile', write('PUT', editing.value))
            await refresh()
            closeEditor()
            toast.success('Profile updated')
          } catch (failure) {
            setError(failure)
          } finally {
            setBusy(false)
          }
        }}>
          {!!editing.warnings?.length && <div className="notice">{editing.warnings.map(warning => <p key={warning}>{warning}</p>)}</div>}
          <ProfileFields value={editing.value} change={value => setEditing({ ...editing, value })} />
          <Preferences value={editing.value} change={value => setEditing({ ...editing, value })} />
          {error != null && <Problem error={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={closeEditor}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button>
          </DialogFooter>
        </form> : <ResumeInput onParsed={({ draft, warnings }) => setEditing({ value: mergeResume(profile, draft), warnings })} />}
      </DialogContent>
    </Dialog>
  </>
}
