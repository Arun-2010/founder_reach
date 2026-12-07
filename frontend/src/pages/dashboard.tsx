import { ArrowRight, Bookmark, Compass, FileText, Mail, Send, UploadCloud, Video } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { AppLink, Empty, Loading, PageTitle, Problem } from '@/components/shared/ui'
import { useResource } from '@/app/workspace'
import { dateTime, statusLabel, type Dashboard as DashboardData } from '@/lib/api'

export function Dashboard() {
  const query = useResource<DashboardData>('/dashboard')
  if (query.isPending) return <Loading />
  if (query.isError) return <Problem error={query.error} retry={() => void query.refetch()} />
  const data = query.data
  const stats = [
    { label: 'Matched founders', count: data.matched, Icon: Compass, tone: 'purple' },
    { label: 'Saved founders', count: data.saved, Icon: Bookmark, tone: 'blue' },
    { label: 'Drafts', count: data.drafts, Icon: FileText, tone: 'mint' },
    { label: 'Test emails sent', count: data.test_sent, Icon: Send, tone: 'purple' },
  ]
  const stages = [stats[0], stats[2], stats[3]]
  const scale = Math.max(1, ...stages.map(stage => stage.count))
  return <>
    <PageTitle title="Your outreach workspace" description="A view of your founder matches, drafts, and test sends." action={<AppLink to="/app/discover"><Compass size={17} /> Discover founders</AppLink>} />
    <div className="stat-grid">{stats.map(({ label, count, Icon, tone }) => <Card className="stat-card" key={label}><span className={'icon-tile ' + tone}><Icon size={19} /></span><strong>{count}</strong><span>{label}</span></Card>)}</div>
    <div className="dashboard-grid">
      <Card className="panel"><div className="panel-heading"><h2>Outreach funnel</h2></div>
        <div className="funnel">{stages.map(({ label, count }, index) => <div className="funnel-row" key={label}><div><span>{label}</span><b>{count}</b></div><div className="bar-track"><span style={{ width: count / scale * 100 + '%', opacity: 1 - index * .2 }} /></div></div>)}</div>
      </Card>
      <Card className="panel"><div className="panel-heading"><h2>Recent activity</h2><AppLink to="/app/outreach" variant="ghost">View all <ArrowRight size={14} /></AppLink></div>
        {data.recent.length ? <ul className="activity-list">{data.recent.map(item => <li key={item.id}><span className="icon-tile"><Mail size={16} /></span><div><strong>{statusLabel[item.status]} · {item.founder}</strong><small>{item.startup} · {dateTime(item.at)}</small></div></li>)}</ul> : <Empty icon={<Mail size={19} />} title="No activity yet" description="Saved drafts and outreach updates will appear here." />}
      </Card>
    </div>
    <div className="quick-grid">
      <Card className="quick-card">
        <span className="icon-tile"><UploadCloud size={20} /></span>
        <div><h3>{data.profile_complete ? 'Update your profile' : 'Build your profile'}</h3><p>Extract skills, projects, education, and experience from your resume.</p></div>
        <AppLink to="/app/profile" params={{ import: 'resume' }} variant="outline">Import resume</AppLink>
      </Card>
      {!data.videos && <Card className="quick-card"><span className="icon-tile"><Video size={20} /></span><div><h3>Add a video pitch</h3><p>Keep a project walkthrough ready to include in an email.</p></div><AppLink to="/app/profile" params={{ tab: 'videos' }} variant="outline">Add a video</AppLink></Card>}
    </div>
  </>
}
