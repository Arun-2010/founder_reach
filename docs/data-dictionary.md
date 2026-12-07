# Data dictionary

SQLite enables foreign keys. The candidate ID is either `local` or `demo`. Workspace-scoped routes enforce isolation for founders, videos, drafts and bookmarks. API timestamps are UTC ISO 8601 and the browser renders them in local time.

| Table | Fields and provenance |
| --- | --- |
| candidates | ID, workspace flag, update timestamp and confirmed profile JSON. The profile stores name, optional email, summary, skills, projects with stable IDs, education, experience, interests, roles, locations and industries. |
| startups | Stable ID, unique workspace/domain, workspace flag and facts JSON. Includes product description, product-domain tags, documented technology tags and source links with checked dates. |
| founders | Stable ID, startup foreign key, workspace flag, unique normalized name per startup and facts JSON. Includes name, title, optional background, education, prior companies, profile link and sourced evidence. |
| founder_contacts | Founder foreign key, optional email, public provenance, ownership scope, source, checked date, syntax and domain status, unknown mailbox status and notes. |
| videos | Candidate foreign key, title, type, HTTPS URL, optional project ID and duration, creation/update timestamps. Hosted video is external. |
| saved_founders | Unique candidate/founder keys and created timestamp. |
| outreach | Candidate/founder foreign keys, subject, body, optional video foreign key, exact URL snapshot, evidence snapshot, generation/quality metadata and status. Send timestamp, transport and test inbox are stored after SMTP acceptance. |
| send_attempts | Outreach foreign key, globally unique idempotency key, transport, actual recipient, sanitized error, outcome and timestamp. Captured, accepted, failed, pending and unknown are audit states. |

Demo fixtures contain no real contact details. Curated CSV source links and dates are supplied by the researcher. The importer validates shape, provenance fields and duplicate identities. It does not independently endorse the supplied facts.
