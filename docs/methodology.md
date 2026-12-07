# Approach

FounderReach supports Indian startup job seekers from resume review through explainable discovery and personalized test outreach. The supplied screenshot guided the lavender palette, sidebar, founder cards, and split composer. The publicly accessible Mapped landing page was reviewed for product context. Authenticated Mapped flows were unavailable during this build. Video pitches use external links so candidates can choose a project or introduction, opt in per email, and manage access through their hosting provider. [Mapped public site](https://mpped.com/)

# Data sourcing

The researched sample covers 20 Indian startups and 20 founders across AI agents, developer tools, enterprise SaaS, finance, and travel. The initial CSV was collected with AI assistance on 7 December 2026. We normalized it to the importer and confirmed each founder's name on the cited company, accelerator, or press-release page. The rows carry company and founder source links and a checked date. Product tags are taken from the supplied industry labels. Technology stack and founder background fields were left blank where the CSV had no evidence. The repository includes a 20-row reviewer sample with source links. Work email addresses are in the local import. The six fictional founders remain available in the demo workspace. [YC India directory](https://www.ycombinator.com/companies/location/india)

# Email-finding method

We reviewed 14 supplied work-address sources across the 20-founder sample. Where the cited Clueso founder address could not be confirmed, we used the company's published general inbox. The import retained 14 public work addresses (70% of companies), comprising five founder-specific addresses (25%) and nine shared company inboxes (45%). Six companies had no contact in the sample. All 14 addresses passed syntax checks and all 14 domains returned MX records. Mailbox status remains unknown. The original research file did not record time per founder, so the labour estimate below uses assumptions. [Retape team page](https://retape.ai/about) · [Clueso public contact](https://www.clueso.io/customers/aspire) · [zingbus public contact](https://www.zingbus.com/)

For 1,000 founders the labour estimate is mean minutes per founder × 1,000 ÷ 60 hours, multiplied by the chosen hourly rate. For illustration, three minutes per founder at ₹200/hour produces 50 person-hours and ₹10,000 in labour. These numbers are assumptions.

Commercial comparisons were checked on 6 December 2026. Hunter Starter lists USD 49 on monthly billing for 2,000 credits per month. A successful Email Finder result uses one credit and a standalone verification uses half a credit. At those rates 1,000 successful finds plus 1,000 standalone checks would use 1,500 credits, within one Starter month. [Hunter plans and credit definitions](https://help.hunter.io/en/articles/6001212-hunter-all-in-one-outreach-plans)

Snov.io Starter lists USD 39 per month for 1,000 credits. Finder and Verifier share the pool and have separate chargeable operations. At one credit per returned prospect and one per classified standalone verification, the same example would use 2,000 credits, above its monthly Starter allowance. Neither service was used or purchased. [Snov.io pricing](https://snov.io/pricing) · [Snov.io credit definitions](https://snov.io/knowledgebase/what-is-a-credit/)

# Matching and personalisation

The ranker fits TF-IDF on startup product and industry text and evaluates project and industry similarity using cosine similarity. The weighted breakdown uses skills 30%, project 25%, industry 20%, recorded background 15%, and location 10%. Unknown components are excluded from the normalized denominator and shown as unknown. Relevance is multiplied by `0.7 + 0.3 × coverage`. Ordering uses adjusted relevance and a stable founder ID. Explanations quote direct overlap and attach available sources. With the confirmed local profile, 18 of 20 founders received a positive match score. Retape, Infer, and Clueso ranked first through third with scores of 14.5, 7.6, and 7.3 out of 100 and 55% evidence coverage each. Retape had the clearest fit because its AI workers operate in finance workflows and the candidate has a finance copilot project. The Infer and Clueso connections were weaker lexical overlaps. These three results are a qualitative spot check, with broader ranking evaluation still open.

The API loads a workspace-scoped snapshot, and LangGraph selects evidence, drafts with Ollama, inserts an opted-in video, validates, optionally repairs once, and assesses quality. The app supplies the greeting, sender introduction, question, and sign-off. Ollama drafts the subject and personalized text with references restricted to the supplied evidence IDs. The fallback template uses facts from that snapshot. The quality rubric scores personalization, company relevance, grounding, clarity, and call to action. The reference IDs, links, placeholders, and headers receive deterministic checks. Human review remains necessary for factual accuracy.

# Tools and AI used

Codex was used to implement and test the repository. The only application LLM integration is Ollama with `qwen2.5:1.5b`, accessed over local HTTP using structured JSON. No AI key is required. The automated branch tests simulate Ollama responses and outages. On 7 December 2026, the fictional Orbitdesk demo used Ollama 0.40.21 on CPU to generate a draft that passed validation without repair and score it with the hybrid rubric. A manual text edit received a fresh hybrid score. The local workspace then generated a Retape draft from the researched record and confirmed profile. Ollama returned a draft that passed all LangGraph checks without repair and received a hybrid quality assessment in a 33-second API run. [Ollama chat API](https://docs.ollama.com/api/chat)

# Tech stack and architecture

React, TypeScript, Vite, Tailwind, official shadcn/ui components and TanStack Query provide the client. FastAPI, SQLAlchemy and SQLite handle local persistence. PyMuPDF extracts text. scikit-learn ranks candidates against company facts. LangGraph provides explicit validation and bounded repair paths. Only a separate confirmation action invokes SMTP. Email snapshots preserve previously included video text and the audit records capture or SMTP acceptance. [LangGraph Graph API](https://docs.langchain.com/oss/python/langgraph/graph-api)

# Costs

No paid software, commercial contact service, external SMTP service, or hosted inference was purchased for this implementation. The app uses local disk, memory, and compute. Time for real research, candidate preparation and review is separate and remains unmeasured. The 1,000-founder illustration in the email-research section excludes hardware and electricity.

# Limitations and trade-offs

Matching is lexical and sparse data reduces coverage. Natural-language grounding is approximate, so a reviewer must check the draft. The app uses local single-user storage, text-only PDF extraction and no durable graph checkpoints. Video availability depends on external permission settings. Test activity is recorded locally, and follow-up and reply labels are manually recorded. No external delivery was attempted. Authenticated reference exploration and a larger relevance evaluation remain open.

# Beyond the product (brownie points)

Prioritize sourced hiring signals with checked dates, comprehensive permissions for real candidate data, retention and export controls, opt-outs, rate limits, and explicit human approvals. If the directory grows, evaluate permitted source APIs, PostgreSQL/pgvector and background import queues. Evaluate consent-based video analytics and recording with permission-aware storage as separate features.
