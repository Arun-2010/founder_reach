import { ArrowRight, Bookmark, ChevronRight, CircleCheck, Compass, FileText, GitBranch, Mail, MapPin, Play, Send, Sparkles, Video } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Brand } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'

const features = [
  { icon: Compass, title: 'Explainable matching', copy: 'See where your skills and projects connect with a startup’s work.' },
  { icon: Sparkles, title: 'Personalized outreach', copy: 'Draft a short email grounded in your profile and founder research.' },
  { icon: Video, title: 'Video pitches', copy: 'Share an introduction or a walkthrough of something you built.' },
  { icon: GitBranch, title: 'Outreach tracking', copy: 'Keep drafts, test sends, and follow-up notes in one place.' },
]

function ProductPreview() {
  return <div className="preview-scene" aria-hidden="true">
    <div className="scene-orbit orbit-one" /><div className="scene-orbit orbit-two" />
    <div className="preview-app">
      <div className="preview-header"><span className="preview-logo"><Compass size={14} /></span><b>Discover founders</b><span className="preview-dot" /><span className="preview-dot" /></div>
      <div className="preview-body">
        <div className="preview-kicker">Founder discovery</div>
        <div className="preview-title">Find your fit</div>
        <div className="preview-company"><div className="preview-company-mark"><Sparkles size={18} /></div><div><b>Orbitdesk</b><span>Applied AI · Bengaluru</span></div><Bookmark size={14} /></div>
        <div className="preview-tags"><span>AI agents</span><span>Python</span><span>RAG</span></div>
        <div className="preview-evidence"><CircleCheck size={14} /> Project and product alignment</div>
        <div className="preview-action">View founder <ChevronRight size={13} /></div>
      </div>
    </div>
    <div className="float-card note-card"><div className="float-icon"><Mail size={17} /></div><div><b>Personalized draft</b><span>Ready for your review</span></div><CircleCheck className="float-check" size={16} /></div>
    <div className="float-card location-card"><div className="float-icon"><MapPin size={17} /></div><div><b>India-focused</b><span>Startup discovery</span></div></div>
    <div className="float-send"><Send size={25} /></div>
  </div>
}

export function Landing() {
  return <div className="landing">
    <header className="landing-header wrap"><Brand /><nav aria-label="Main navigation"><a href="#features">Features</a><a href="#how">How it works</a></nav><Button asChild size="sm"><Link to="/onboarding">Get started <ArrowRight size={15} /></Link></Button></header>
    <main>
      <section className="hero wrap" aria-labelledby="hero-title">
        <div className="hero-copy">
          <span className="eyebrow"><Sparkles size={14} /> Built for Indian startup job seekers</span>
          <h1 id="hero-title">Find the right startups.<br />Reach the right <span>founders.</span></h1>
          <p>Turn your resume and projects into relevant startup matches and thoughtful founder outreach.</p>
          <div className="hero-actions"><Button asChild><Link to="/onboarding">Get started <ArrowRight size={18} /></Link></Button><Button asChild variant="outline"><Link to="/app?workspace=demo"><Play size={16} /> Explore demo</Link></Button></div>
        </div>
        <ProductPreview />
      </section>
      <section className="feature-strip wrap" id="features" aria-label="Features">
        {features.map(({ icon: Icon, title, copy }) => <article key={title}><span className="icon-tile"><Icon size={19} /></span><div><h2>{title}</h2><p>{copy}</p></div></article>)}
      </section>
      <section className="how wrap" id="how">
        <div className="section-heading"><h2>From resume to first draft</h2><p>Find founders whose work you can speak to, then decide how to reach out.</p></div>
        <div className="how-grid">
          {[[FileText, 'Build your profile', 'Upload a PDF or enter your skills, projects, and preferences by hand.'],
            [Compass, 'Find relevant founders', 'Explore sourced company facts and see the evidence behind each match.'],
            [Mail, 'Write your outreach', 'Personalize a draft, check its quality, then preview and send to a test inbox.']].map(([Icon, title, copy]) => {
            const StepIcon = Icon as typeof Mail
            return <article key={String(title)}><span className="icon-tile"><StepIcon size={20} /></span><h3>{String(title)}</h3><p>{String(copy)}</p></article>
          })}
        </div>
      </section>
    </main>
    <footer className="landing-footer wrap"><Brand /><Link className="text-link" to="/app?workspace=demo">Explore demo <ArrowRight size={15} /></Link></footer>
  </div>
}
