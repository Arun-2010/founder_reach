import argparse
import csv
import re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

from sqlalchemy import select

from .database import Base, SessionLocal, engine
from .models import Candidate, Founder, FounderContact, Startup
from .schemas import Contact, FounderFacts, Profile, Project, Source, StartupFacts, public_https
from .services.email_checks import check_address

DEMO_PROFILE = Profile(
    name="Demo Candidate",
    summary="Early-career developer interested in Python, applied AI, and building tools that solve everyday problems. This is a fictional demo profile.",
    skills=["Python", "FastAPI", "React", "TypeScript", "RAG", "AI agents", "SQL"],
    interests=["AI agents", "developer tools", "travel technology"],
    preferred_roles=["Full-stack Engineer", "AI Engineer"],
    preferred_locations=["Bengaluru", "Remote"],
    preferred_industries=["Applied AI", "Developer Tools", "Travel Tech"],
    education=["B.Tech in Computer Science"],
    experience=["Built and tested small full-stack prototypes for coursework."],
    projects=[
        Project(id="booking-assistant", title="Booking Assistant",
                description="I built a Python and FastAPI assistant that uses RAG to answer travel booking questions from policy documents.",
                tags=["Python", "FastAPI", "RAG", "AI agents", "travel technology"]),
        Project(id="trace-desk", title="Trace Desk",
                description="I built a React and TypeScript dashboard for exploring API traces and debugging service errors.",
                tags=["React", "TypeScript", "developer tools", "observability"]),
    ],
)

# Entirely fictional records. No externally linked sources or contact guesses.
DEMO_FOUNDERS = [
    ("orbit", "Orbitdesk", "Rohan Mehta", "Co-founder & CTO", "Applied AI", "Bengaluru",
     "Orbitdesk builds AI agents for customer support. Its product uses RAG to answer questions from policy documents.",
     ["AI agents", "RAG", "customer support"], ["Python", "FastAPI"]),
    ("trace", "Traceforge", "Ananya Sharma", "Co-founder", "Developer Tools", "Remote",
     "Traceforge helps developers explore API traces, debug errors, and share observability dashboards.",
     ["developer tools", "observability", "API"], ["React", "TypeScript"]),
    ("wayfarer", "Wayfarer Labs", "Karan Rao", "Founder & CEO", "Travel Tech", "Bengaluru",
     "Wayfarer Labs builds travel booking workflows that help operators manage itineraries and booking changes.",
     ["travel technology", "booking workflows"], ["Python", "SQL"]),
    ("ledger", "Ledgerfern", "Meera Nair", "Co-founder", "Fintech", "Mumbai",
     "Ledgerfern develops reconciliation workflows for small finance teams.",
     ["reconciliation", "finance"], ["SQL"]),
    ("relay", "Relayfield", "Ishaan Shah", "Founder", "B2B SaaS", "Pune",
     "Relayfield builds planning and handoff tools for small operations teams.",
     ["team workflows", "planning"], ["React"]),
    ("index", "Indexleaf", "Priya Menon", "Co-founder & CTO", "Applied AI", "Remote",
     "Indexleaf develops document search for small teams and uses RAG to surface answers from internal knowledge.",
     ["RAG", "document search"], ["Python"]),
]


def ensure_demo(session):
    fresh = False
    for mode in ("local", "demo"):
        if session.get(Candidate, mode) is None:
            profile = DEMO_PROFILE if mode == "demo" else Profile()
            session.add(Candidate(id=mode, is_demo=mode == "demo", profile=profile.model_dump()))
            fresh = True
    for slug, name, founder, title, industry, location, description, tags, tech in DEMO_FOUNDERS:
        ident = f"demo-{slug}"
        if session.get(Startup, ident) is not None:
            continue
        startup = Startup(id=ident, is_demo=True, domain=None, facts=StartupFacts(
            name=name, industry=industry, location=location, description=description,
            product_tags=tags, technology_tags=tech,
        ).model_dump())
        session.add(startup)
        session.flush()
        session.add(Founder(id=ident, startup_id=ident, name_key=founder.casefold(), is_demo=True,
                            facts=FounderFacts(name=founder, title=title).model_dump()))
        fresh = True
    if fresh:
        session.commit()


def initialize():
    Base.metadata.create_all(engine)
    with SessionLocal() as session:
        ensure_demo(session)


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", value.casefold()).strip("-")


def tags(value):
    return list(dict.fromkeys(tag.strip() for tag in value.split("|") if tag.strip()))


def import_csv(session, filename: Path, lookup: bool = False):
    seen = set()
    startups = {}
    count = 0
    with filename.open(encoding="utf-8-sig", newline="") as handle:
        rows = csv.DictReader(handle)
        for row in rows:
            if not any(row.values()):
                continue
            try:
                row = {key: (value or "").strip() for key, value in row.items() if key}
                checked_at = date.fromisoformat(row["checked_at"]).isoformat()
                website = public_https(row["website"])
                domain = (urlsplit(website).hostname or "").removeprefix("www.").rstrip(".")
                startup_id = "local-" + slug(row["startup_id"] or domain)[:72]
                company_source = Source(url=public_https(row["company_source_url"]), checked_at=checked_at, label="Company source")
                founder_source = Source(url=public_https(row["founder_source_url"]), checked_at=checked_at, label="Founder source")
                company = StartupFacts(
                    name=row["company_name"], website=website, location=row["location"], industry=row["industry"],
                    description=row["product_description"], product=row.get("product_name", ""),
                    product_tags=tags(row["product_tags"]), technology_tags=tags(row["technology_tags"]),
                    source_urls=[company_source], checked_at=checked_at,
                )
                if not company.description.strip():
                    raise ValueError("A sourced product description is required")
                founder_url = row["founder_profile_url"]
                person = FounderFacts(
                    name=row["founder_name"], title=row["founder_title"], background=row["founder_background"],
                    education=tags(row.get("founder_education", "")), past_companies=tags(row.get("founder_past_companies", "")),
                    professional_profile_url=public_https(founder_url) if founder_url else None,
                    source_urls=[founder_source], checked_at=checked_at,
                )
                founder_id = startup_id + "-" + slug(person.name)[:20]
                if founder_id in seen:
                    raise ValueError("Duplicate founder or colliding founder slug")
                seen.add(founder_id)
                if startup_id in startups and startups[startup_id] != company:
                    raise ValueError("Repeated startup rows must use the same company facts")
                startups[startup_id] = company
                company_record = session.get(Startup, startup_id)
                domain_record = session.scalar(select(Startup).where(Startup.domain == domain, Startup.is_demo.is_(False)))
                if domain_record and domain_record.id != startup_id:
                    raise ValueError("Company domain is already assigned to another startup ID")
                if company_record and company_record.domain != domain:
                    raise ValueError("Startup ID is already assigned to another domain")
                if not company_record:
                    company_record = Startup(id=startup_id, is_demo=False, domain=domain)
                    session.add(company_record)
                company_record.facts = company.model_dump()
                founder = session.get(Founder, founder_id)
                if founder and founder.name_key != person.name.casefold():
                    raise ValueError("Founder slug conflicts with an existing founder")
                if not founder:
                    founder = Founder(id=founder_id, startup_id=startup_id, is_demo=False, name_key=person.name.casefold())
                    session.add(founder)
                founder.facts = person.model_dump()
                session.flush()
                contact = Contact(notes=row.get("notes", ""))
                if row["public_professional_email"]:
                    address, syntax, mail_domain = check_address(row["public_professional_email"], lookup)
                    contact = Contact(email=address, source_url=public_https(row["email_source_url"]),
                                      provenance="public_listed", ownership=row.get("email_ownership") or "unknown",
                                      syntax_status=syntax, domain_status=mail_domain, checked_at=checked_at,
                                      notes=row.get("notes", ""))
                existing_contact = session.get(FounderContact, founder_id)
                if existing_contact:
                    existing_contact.data = contact.model_dump()
                else:
                    session.add(FounderContact(founder_id=founder_id, data=contact.model_dump()))
                count += 1
            except (KeyError, ValueError) as error:
                raise ValueError(f"CSV line {rows.line_num}: {error}") from error
    session.commit()
    return count


def main():
    parser = argparse.ArgumentParser(description="Initialize SQLite and optionally import curated founder research")
    parser.add_argument("--file", type=Path)
    parser.add_argument("--check-dns", action="store_true", help="Run bounded MX lookups for supplied public emails")
    args = parser.parse_args()
    initialize()
    if args.file:
        with SessionLocal() as session:
            try:
                print(f"Imported {import_csv(session, args.file, args.check_dns)} founder records.")
            except (ValueError, OSError) as error:
                parser.exit(2, f"{error}\n")
    else:
        print("Initialized local and fictional demo workspaces.")


if __name__ == "__main__":
    main()
