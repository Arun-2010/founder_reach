import re
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer

from ..schemas import Component, FounderFacts, Match, Profile, StartupFacts

ALIASES = {
    "javascript": "JavaScript", "js": "JavaScript", "typescript": "TypeScript", "ts": "TypeScript",
    "node.js": "Node.js", "nodejs": "Node.js", "react.js": "React", "reactjs": "React",
    "python": "Python", "fastapi": "FastAPI", "java": "Java", "c++": "C++", "c#": "C#",
    "c programming": "C", "react": "React", "sql": "SQL", "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL", "sqlite": "SQLite", "mongodb": "MongoDB", "redis": "Redis",
    "docker": "Docker", "kubernetes": "Kubernetes", "aws": "AWS", "django": "Django",
    "flask": "Flask", "ollama": "Ollama", "langgraph": "LangGraph", "langchain": "LangChain",
    "retrieval augmented generation": "RAG", "rag": "RAG", "llm": "LLM", "llms": "LLM",
    "ai agent": "AI agents", "ai agents": "AI agents", "machine learning": "Machine learning",
    "pytorch": "PyTorch", "tensorflow": "TensorFlow", "scikit-learn": "scikit-learn",
    "html": "HTML", "css": "CSS", "rust": "Rust", "golang": "Go", "git": "Git",
}
SKILL_PATTERN = re.compile(r"(?<![\w+#])(" + "|".join(map(re.escape, sorted(ALIASES, key=len, reverse=True))) + r")(?![\w+#])", re.I)
AMBIGUOUS = {"js", "ts"}


def extract_skills(text: str, aliases: bool = False):
    return list(dict.fromkeys(ALIASES[m.group().casefold()] for m in SKILL_PATTERN.finditer(text)
                              if aliases or m.group().casefold() not in AMBIGUOUS))


def normalized(value: str):
    key = " ".join(value.casefold().split())
    return ALIASES.get(key, key).casefold()


def values(items: list[str]):
    return {normalized(item): item for item in items if item.strip()}


def startup_text(company: StartupFacts) -> str:
    return " ".join((company.description, company.product, company.industry, *company.product_tags, *company.technology_tags))


@lru_cache(maxsize=8)
def corpus(texts: tuple[str, ...]):
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), stop_words="english", sublinear_tf=True)
    try:
        return vectorizer, vectorizer.fit_transform(texts)
    except ValueError:
        return None, None


def lexical(documents, company_index, texts):
    if not documents:
        return []
    vectorizer, vectors = corpus(texts)
    if vectorizer is None:
        return [0.0] * len(documents)
    return (vectorizer.transform(documents) @ vectors[company_index].T).toarray().ravel().clip(0, 1).tolist()


def rank(profile: Profile, company: StartupFacts, founder: FounderFacts, company_index: int, texts: tuple[str, ...]):
    source = next(iter(company.source_urls), None)
    founder_source = next(iter(founder.source_urls), None)
    skills, technologies, product_tags = map(values, (profile.skills, company.technology_tags, company.product_tags))
    common = skills.keys() & (technologies.keys() | product_tags.keys())
    tech_overlap = sorted(skills[key] for key in common if key in technologies)
    domain_overlap = sorted(skills[key] for key in common if key not in technologies)
    skill_reason = " · ".join(filter(None, [
        "Documented technologies: " + ", ".join(tech_overlap) if tech_overlap else "",
        "Product-domain overlap: " + ", ".join(domain_overlap) if domain_overlap else "",
    ]))

    projects = [p for p in profile.projects if p.description or p.tags]
    project_scores = lexical([" ".join((p.title, p.description, *p.tags)) for p in projects], company_index, texts)
    index = max(range(len(project_scores)), key=project_scores.__getitem__) if project_scores else None
    similarity = project_scores[index] if index is not None and startup_text(company).strip() else None
    project = projects[index] if similarity and index is not None else None

    preferences = values(profile.preferred_industries + profile.interests)
    company_industries = values([company.industry, *company.product_tags])
    industry_common = sorted(preferences[key] for key in preferences.keys() & company_industries.keys())
    industry = None
    if preferences and company_industries:
        industry = 1.0 if industry_common else lexical([" ".join(preferences.values())], company_index, texts)[0]

    schools, employers = values(profile.education), values(profile.experience)
    founder_schools, founder_employers = values(founder.education), values(founder.past_companies)
    background_known = (schools and founder_schools) or (employers and founder_employers)
    background = sorted({schools[key] for key in schools.keys() & founder_schools.keys()}
                        | {employers[key] for key in employers.keys() & founder_employers.keys()})
    locations = values(profile.preferred_locations)
    location_match = normalized(company.location) in locations
    components = [
        Component(key="skills", label="Skills alignment", weight=30,
                  value=len(common) / len(skills) if skills and (technologies or product_tags) else None,
                  evidence=skill_reason, source=source),
        Component(key="projects", label="Project relevance", weight=25, value=similarity,
                  evidence=f"{project.title} overlaps with {company.name}'s documented product language." if project else "",
                  source=source),
        Component(key="industry", label="Industry relevance", weight=20, value=industry,
                  evidence="Shared industry interests: " + ", ".join(industry_common) if industry_common else "", source=source),
        Component(key="background", label="Common background", weight=15,
                  value=float(bool(background)) if background_known else None,
                  evidence="Exact recorded background overlap: " + ", ".join(background) if background else "",
                  source=founder_source),
        Component(key="location", label="Location fit", weight=10,
                  value=float(location_match) if locations and company.location else None,
                  evidence=f"{company.location} matches a location preference." if location_match else "", source=source),
    ]
    known = [item for item in components if item.value is not None]
    weight = sum(item.weight for item in known)
    raw = 100 * sum(item.weight * item.value for item in known) / weight if weight else None
    coverage = weight / 100
    return Match(raw_score=raw, score=raw * (0.7 + 0.3 * coverage) if raw is not None else None,
                 coverage=coverage, components=components, reasons=[item.evidence for item in components if item.evidence],
                 project_id=project.id if project else None)
