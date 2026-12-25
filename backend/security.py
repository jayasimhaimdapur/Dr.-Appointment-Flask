import re
import ssl

LOCAL_HOST_RE = re.compile(r"^(localhost|::1|127\.\d+\.\d+\.\d+)$", re.IGNORECASE)


def ssl_options(host: str, verify_certificate: bool = True) -> dict:
    """Match src/security.js: plain local loopback, TLS for remote hosts."""
    if LOCAL_HOST_RE.match(host):
        return {}
    if verify_certificate:
        return {"ssl": ssl.create_default_context()}
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    return {"ssl": ctx}
