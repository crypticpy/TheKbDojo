# Security Policy

## Reporting a vulnerability

Please report vulnerabilities privately through [GitHub's private vulnerability reporting](https://github.com/crypticpy/TheKbDojo/security/advisories/new) rather than opening a public issue. Include steps to reproduce and the affected component (backend route, connector, frontend, etc.). You should receive a response within a week.

## Supported versions

Only the latest code on `main` is supported. There are no maintained release branches.

## Deployment security model

KBDojo2 is designed as a **single-user or trusted-network tool**. Be aware of the following before deploying it anywhere reachable by untrusted users:

- **No authentication or authorization**: the app has no user accounts. Anyone who can reach the frontend or backend ports can use every feature, including AI endpoints that spend your API credits and (if enabled) connector write-back to ServiceNow.
- **No database**: job state lives in process memory and is lost on restart.
- **API credentials**: OpenAI/Azure/connector credentials are read from a server-side `.env` file and are never sent to the client. Keep `.env` out of version control (it is gitignored).
- **Connector hardening**: outbound connector requests are restricted to HTTPS hosts on the `CONNECTORS_ALLOWED_HOSTS` allowlist, with private-IP ranges blocked (`backend/app/connectors/security.py`). ServiceNow write-back is double-gated behind the `write_kb` capability and `SERVICENOW_ALLOW_WRITE`.

If you expose a deployment publicly, put it behind your own authentication layer (reverse proxy with SSO, VPN, etc.).
