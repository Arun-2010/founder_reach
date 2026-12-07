import re

from ..schemas import Check, public_https

LINK = re.compile(r"https?://[^\s<>\[\]]+|(?:javascript|data|file):[^\s]+", re.I)
PLACEHOLDER = re.compile(r"\{\{[^}]+\}\}|\[(?:your|founder|company|insert|candidate|name)[^\]]*\]|<[^>]+>", re.I)
UNSAFE_HEADER = re.compile(r"[\x00-\x1f\x7f]")
UNSAFE_BODY = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
SIGNOFF = re.compile(r"(?im)^(?:thanks(?: again)?|thank you|(?:best|kind) regards|regards|best|sincerely|cheers)[,!]?[ \t]*$")


def links(body: str, expected_url: str | None = None):
    return [url if url == expected_url else url.rstrip(".,!?);") for url in LINK.findall(body)]


def insert_video(body: str, video: dict | None):
    if not video or video["url"] in links(body, video["url"]):
        return body
    label = "Intro video" if video["type"] == "intro" else "Project demo"
    duration = f" ({video['duration_seconds']} sec)" if video.get("duration_seconds") else ""
    line = f"{label}{duration}: {video['url']}"
    closing = list(SIGNOFF.finditer(body))
    if closing:
        pos = closing[-1].start()
        return f"{body[:pos].rstrip()}\n\n{line}\n\n{body[pos:]}"
    return f"{body.rstrip()}\n\n{line}"


def check_draft(subject: str, body: str, video_url: str | None, *, generated: bool = False):
    found_links = links(body, video_url)
    safe_links = True
    for url in found_links:
        try:
            public_https(url)
        except ValueError:
            safe_links = False
    return [
        Check(code="required", passed=bool(subject.strip() and body.strip()), detail="Enter a subject and email body."),
        Check(code="headers", passed=not UNSAFE_HEADER.search(subject) and not UNSAFE_BODY.search(body),
              detail="Remove line breaks from the subject and control characters from the body."),
        Check(code="length", passed=len(subject) <= 180 and len(body) <= 8000 and (not generated or len(body.split()) <= 180),
              detail="Shorten the subject or email."),
        Check(code="placeholders", passed=not PLACEHOLDER.search(subject + "\n" + body), detail="Replace unresolved placeholders and remove markup."),
        Check(code="links", passed=safe_links and (not generated or all(url == video_url for url in found_links)),
              detail="Use only approved HTTPS links."),
        Check(code="video_count", passed=(not video_url or found_links.count(video_url) == 1) and len(found_links) == len(set(found_links)),
              detail="Include the selected video exactly once and remove repeated links."),
    ]
