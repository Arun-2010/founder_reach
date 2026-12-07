from functools import lru_cache

import dns.exception
import dns.resolver
from email_validator import EmailNotValidError, validate_email


@lru_cache(maxsize=512)
def domain_status(domain: str) -> str:
    try:
        answers = dns.resolver.resolve(domain, "MX", lifetime=2, search=False)
        return "mx_found" if any(str(answer.exchange) != "." for answer in answers) else "no_mail"
    except dns.resolver.NXDOMAIN:
        return "invalid_domain"
    except dns.resolver.NoAnswer:
        return "no_mx"
    except (dns.exception.DNSException, OSError):
        return "unknown"


def check_address(address: str, lookup: bool) -> tuple[str, str, str]:
    try:
        email = validate_email(address, check_deliverability=False)
    except EmailNotValidError as error:
        raise ValueError("Invalid public professional email") from error
    return email.normalized, "valid", domain_status(email.ascii_domain) if lookup else "unknown"
