#!/usr/bin/env python3
"""
Production launcher for KB Dojo.

Responsibilities:
- Validate critical environment configuration and surface clear messages.
- Start backend (FastAPI/Uvicorn) in production mode (no reload), with structured logging flags.
- Wait for backend readiness via /health.
- Ensure frontend dependencies and build are present (npm ci if node_modules missing; build if .next missing or stale).
- Start Next.js in production (npm start) with NODE_ENV=production and BACKEND_ORIGIN pointing to the backend.
- Readiness probe for frontend root ("/").
- Graceful shutdown on SIGINT/SIGTERM with termination propagated to child processes and process groups.
- Avoid dev-only flags used by run_dev.py.
"""

from __future__ import annotations

import os
import signal
import socket
import subprocess  # nosec B404 - launcher orchestrates local processes
import sys
import time
from collections.abc import Iterable
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

# ---- Constants and Defaults ----
REPO_ROOT = Path(__file__).resolve().parent
BACKEND_DIR = REPO_ROOT / "backend"
FRONTEND_DIR = REPO_ROOT / "frontend"

DEFAULT_BACKEND_HOST = os.getenv("HOST", "0.0.0.0")
DEFAULT_BACKEND_PORT = int(os.getenv("PORT", "8000"))
DEFAULT_FRONTEND_HOST = os.getenv("FRONTEND_HOST", "0.0.0.0")
DEFAULT_FRONTEND_PORT = int(os.getenv("FRONTEND_PORT", "3000"))

NPM_CMD = "npm.cmd" if sys.platform == "win32" else "npm"

# Track child processes for coordinated shutdown
processes: list[dict[str, object]] = []


# ---- Utilities ----
def read_env_file_into(env: dict[str, str], env_path: Path) -> dict[str, str]:
    """Merge simple KEY=VALUE pairs from a .env file into a copy of env."""
    merged = dict(env)
    if env_path.exists():
        for raw in env_path.read_text().splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            merged[key.strip()] = value.strip()
    return merged


def get_ai_provider_info() -> tuple[str, dict[str, str]]:
    """
    Detect which AI provider is configured (OpenAI or Azure).
    Returns (provider_name, details).
    """
    env_vars = read_env_file_into(os.environ.copy(), REPO_ROOT / ".env")
    use_azure = env_vars.get("USE_AZURE_AI", "false").lower() == "true"

    if use_azure:
        endpoint = env_vars.get("AZURE_OPENAI_ENDPOINT", "")
        gpt4o = env_vars.get("AZURE_DEPLOYMENT_GPT4O", "gpt-4o")
        gpt5 = env_vars.get("AZURE_DEPLOYMENT_GPT5", "gpt-5")
        return (
            "Azure AI",
            {
                "endpoint": endpoint or "Not configured",
                "models": f"{gpt4o}, {gpt5}",
                "api_version": env_vars.get("AZURE_OPENAI_API_VERSION", "preview"),
            },
        )
    else:
        has_key = "OPENAI_API_KEY" in env_vars and bool(env_vars.get("OPENAI_API_KEY"))
        return (
            "OpenAI",
            {
                "configured": "Yes" if has_key else "No API key found",
                "models": "gpt-4o, gpt-4, gpt-5",
            },
        )


def validate_environment() -> tuple[list[str], list[str]]:
    """
    Validate key environment variables. Return (warnings, errors).
    We don't hard-fail on missing AI credentials; we surface explicit warnings.
    """
    warnings: list[str] = []
    errors: list[str] = []

    env = read_env_file_into(os.environ.copy(), REPO_ROOT / ".env")

    # Environment
    env_value = env.get("ENVIRONMENT", "").lower()
    if env_value not in ("production",):
        warnings.append(
            "ENVIRONMENT is not 'production'. It will be forced to 'production' for child processes."
        )

    # AI configuration
    use_azure = env.get("USE_AZURE_AI", "false").lower() == "true"
    if use_azure:
        endpoint = env.get("AZURE_OPENAI_ENDPOINT", "")
        has_managed_identity = env.get("AZURE_USE_MANAGED_IDENTITY", "false").lower() == "true"
        has_api_key = bool(env.get("AZURE_OPENAI_API_KEY", ""))

        if not endpoint:
            warnings.append(
                "AZURE_OPENAI_ENDPOINT is not set. Azure AI client cannot initialize; AI features will be disabled."
            )
        if not (has_managed_identity or has_api_key):
            warnings.append(
                "Neither AZURE_USE_MANAGED_IDENTITY=true nor AZURE_OPENAI_API_KEY is set. Azure AI auth not configured; AI features will be disabled."
            )
    else:
        if not env.get("OPENAI_API_KEY"):
            warnings.append(
                "OPENAI_API_KEY is not set. OpenAI features will be unavailable; application will still start."
            )

    # Frontend URL used by CORS in backend when ENVIRONMENT=production
    if not env.get("FRONTEND_URL"):
        warnings.append(
            "FRONTEND_URL is not set. In production, CORS may be restrictive; backend will fall back to defaults."
        )

    return warnings, errors


def is_port_in_use(port: int, host: str = "127.0.0.1") -> bool:
    """Return True if a TCP connection to host:port can be made."""
    try:
        with socket.create_connection((host, port), timeout=0.5):
            return True
    except OSError:
        return False


def ensure_ports_available(ports: Iterable[tuple[str, int]]) -> None:
    """
    Ensure given (name, port) pairs are free. Exit with error if any are occupied.
    Production launcher should not kill existing processes automatically.
    """
    occupied: list[str] = []
    for name, port in ports:
        if is_port_in_use(port):
            occupied.append(f"{name} port {port}")

    if occupied:
        msg = "Ports in use: " + ", ".join(occupied)
        print(f"ERROR: {msg}")
        print("Stop existing processes or adjust port configuration, then retry.")
        sys.exit(2)


def wait_for_http_ready(url: str, timeout_seconds: int, name: str) -> None:
    """Poll url until HTTP 200 OK or timeout, then proceed or raise SystemExit."""
    print(f"Waiting for {name} readiness at {url} (timeout {timeout_seconds}s)...")
    start = time.time()
    delay = 0.25
    while time.time() - start < timeout_seconds:
        try:
            req = Request(url, headers={"User-Agent": "kb-dojo-runner/1.0"})
            with urlopen(req, timeout=2) as resp:  # nosec B310 - fixed localhost http URL
                code = resp.getcode()
                if code == 200:
                    # Optional: parse and assert health schema minimally if JSON
                    try:
                        if "application/json" in (resp.getheader("Content-Type") or ""):
                            resp.read()
                            # We skip deep validation to keep startup fast and robust.
                        # Ready
                    except Exception:  # nosec B110 - best-effort content-type peek
                        pass
                    print(f"{name} is ready.")
                    return
        except HTTPError:
            # 404/500 during boot; keep polling
            pass
        except URLError:
            # Connection refused/not yet listening; keep polling
            pass
        except Exception:  # nosec B110 - keep polling until overall timeout
            pass

        time.sleep(delay)
        # backoff up to 1s
        delay = min(1.0, delay * 1.5)

    print(f"ERROR: {name} did not become ready at {url} within {timeout_seconds}s.")
    sys.exit(3)


def latest_mtime(paths: list[Path]) -> float:
    """Return the latest modification time across files under given paths."""
    latest = 0.0
    for p in paths:
        if p.is_file():
            latest = max(latest, p.stat().st_mtime)
        elif p.is_dir():
            for sub in p.rglob("*"):
                if sub.is_file():
                    try:
                        latest = max(latest, sub.stat().st_mtime)
                    except FileNotFoundError:
                        # File changed during traversal; ignore
                        continue
    return latest


def ensure_frontend_dependencies(frontend_dir: Path) -> None:
    """Run npm ci if node_modules is missing."""
    node_modules = frontend_dir / "node_modules"
    if not node_modules.exists():
        print("frontend: node_modules missing → running 'npm ci'...")
        run_blocking(
            [NPM_CMD, "ci"],
            cwd=str(frontend_dir),
            env=with_env({"NODE_ENV": "production", "CI": "true"}),
            name="npm ci",
            shell=(
                sys.platform == "win32"
            ),  # nosec B604 - static command; Windows npm needs a shell
        )
        print("frontend: dependencies installed.")


def ensure_frontend_build(frontend_dir: Path, backend_origin: str) -> None:
    """
    Build Next.js if .next is missing or stale compared to src/config files.
    """
    next_build_dir = frontend_dir / ".next"
    need_build = False

    relevant_paths = [
        frontend_dir / "src",
        frontend_dir / "package.json",
        frontend_dir / "package-lock.json",
        frontend_dir / "next.config.mjs",
        frontend_dir / "tsconfig.json",
        frontend_dir / "tailwind.config.js",
    ]

    if not next_build_dir.exists():
        need_build = True
        reason = ".next directory missing"
    else:
        src_mtime = latest_mtime([p for p in relevant_paths if p.exists()])
        build_mtime = latest_mtime([next_build_dir])
        if src_mtime > build_mtime:
            need_build = True
            reason = f"source files newer than build ({src_mtime:.0f} > {build_mtime:.0f})"
        else:
            reason = "build up-to-date"

    if need_build:
        print(f"frontend: {reason} → running 'npm run build'...")
        env = with_env(
            {
                "NODE_ENV": "production",
                "NEXT_TELEMETRY_DISABLED": "1",
                # Ensure rewrites target the local backend
                "BACKEND_ORIGIN": backend_origin,
            }
        )
        run_blocking(
            [NPM_CMD, "run", "build"],
            cwd=str(frontend_dir),
            env=env,
            name="npm run build",
            shell=(
                sys.platform == "win32"
            ),  # nosec B604 - static command; Windows npm needs a shell
        )
        print("frontend: build complete.")
    else:
        print(f"frontend: {reason}.")


def with_env(extra: dict[str, str]) -> dict[str, str]:
    """Return a child env dict with enforced production defaults plus extras."""
    env = os.environ.copy()
    env.setdefault("LOG_LEVEL", "INFO")
    env["ENVIRONMENT"] = "production"
    # Avoid leaking dev flags to child processes
    env.pop("PYTHONUNBUFFERED", None)
    env.update(extra)
    return env


def start_process(
    cmd: list[str],
    cwd: Path,
    name: str,
    env: dict[str, str] | None = None,
    shell: bool = False,
) -> subprocess.Popen:
    """
    Start a subprocess in its own process group for reliable termination.
    """
    print(f"Starting {name}: {' '.join(cmd)} (cwd={cwd})")
    proc_env: dict[str, str] = env or os.environ.copy()

    # Create a new process group/session for group termination later
    if sys.platform == "win32":
        # CREATE_NEW_PROCESS_GROUP = 0x00000200
        p = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            env=proc_env,
            shell=shell,  # nosec B602 - static command; Windows needs a shell for npm.cmd
            stdout=None,
            stderr=None,
            stdin=None,
            creationflags=0x00000200,
        )
    else:
        p = subprocess.Popen(
            cmd,
            cwd=str(cwd),
            env=proc_env,
            shell=shell,  # nosec B602 - static command; Windows needs a shell for npm.cmd
            stdout=None,
            stderr=None,
            stdin=None,
            preexec_fn=os.setsid,
        )
    processes.append({"name": name, "process": p})
    print(f"{name} started (PID: {p.pid})")
    return p


def run_blocking(
    cmd: list[str],
    cwd: str,
    env: dict[str, str],
    name: str,
    shell: bool = False,
) -> None:
    """Run a blocking command and raise SystemExit on non-zero exit code."""
    print(f"Running: {' '.join(cmd)} (cwd={cwd})")
    result = subprocess.run(  # nosec B602 - static command; Windows needs a shell for npm.cmd
        cmd, cwd=cwd, env=env, shell=shell
    )
    if result.returncode != 0:
        print(f"ERROR: Command failed ({name}) with exit code {result.returncode}")
        sys.exit(result.returncode)


def terminate_process(p: subprocess.Popen, name: str) -> None:
    """Attempt graceful termination, falling back to kill."""
    if p.poll() is not None:
        return

    try:
        if sys.platform == "win32":
            p.terminate()
        else:
            # Terminate the whole group
            try:
                os.killpg(os.getpgid(p.pid), signal.SIGTERM)
            except Exception:
                p.terminate()
    except Exception as e:
        print(f"Warning: failed to send terminate to {name} (PID {p.pid}): {e}")

    # Wait briefly
    try:
        p.wait(timeout=5)
    except Exception:
        try:
            if sys.platform == "win32":
                p.kill()
            else:
                try:
                    os.killpg(os.getpgid(p.pid), signal.SIGKILL)
                except Exception:
                    p.kill()
        except Exception as e:
            print(f"Warning: failed to kill {name} (PID {p.pid}): {e}")


def signal_handler(_sig, _frame):
    """Handles SIGINT/SIGTERM to gracefully shut down child processes."""
    print("\nSignal received, terminating services...")
    for info in processes:
        p = info["process"]
        name = info["name"]
        if isinstance(p, subprocess.Popen):
            terminate_process(p, str(name))
    print("All services stopped. Exiting.")
    sys.exit(0)


# Register signal handlers
signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)


def main() -> None:
    # Validate environment and show provider info
    warnings, errors = validate_environment()
    provider, details = get_ai_provider_info()

    print("\n**************************************************")
    print("Starting KB Dojo in PRODUCTION mode")
    print("**************************************************")
    print(f"AI Provider: {provider}")
    if provider == "Azure AI":
        print(f"  • Endpoint: {details.get('endpoint')}")
        print(f"  • Models: {details.get('models')}")
        print(f"  • API Version: {details.get('api_version')}")
    else:
        print(f"  • Status: {details.get('configured')}")
        print(f"  • Available Models: {details.get('models')}")
    if warnings:
        print("\nWarnings:")
        for w in warnings:
            print(f"  - {w}")
    if errors:
        print("\nErrors:")
        for e in errors:
            print(f"  - {e}")
        sys.exit(1)
    print("**************************************************\n")

    # Ensure required ports are free (do not auto-kill in production)
    ensure_ports_available(
        [
            ("Backend", DEFAULT_BACKEND_PORT),
            ("Frontend", DEFAULT_FRONTEND_PORT),
        ]
    )

    # Backend command (no dev-only flags). Exactly one worker: job state
    # and WebSocket fan-out are process-local (Stage 6, Option 1); the
    # graceful-shutdown timeout bounds the wait before the job drain runs.
    backend_cmd = [
        sys.executable,
        "-m",
        "uvicorn",
        "app.main:app",
        "--host",
        DEFAULT_BACKEND_HOST,
        "--port",
        str(DEFAULT_BACKEND_PORT),
        "--workers",
        "1",
        "--timeout-graceful-shutdown",
        "20",
        "--proxy-headers",
        "--forwarded-allow-ips",
        "*",
        "--log-level",
        os.getenv("LOG_LEVEL", "info").lower(),
        # For JSON/structured logging, a log config would be passed here (omitted to avoid external files).
    ]

    # Start backend
    backend_env = with_env(
        {
            "LOG_LEVEL": os.getenv("LOG_LEVEL", "INFO"),
        }
    )
    start_process(backend_cmd, BACKEND_DIR, "Backend", env=backend_env)

    # Backend readiness
    backend_health_url = f"http://127.0.0.1:{DEFAULT_BACKEND_PORT}/health"
    wait_for_http_ready(backend_health_url, timeout_seconds=90, name="Backend")

    # Prepare frontend (deps + build if needed)
    backend_origin = f"http://127.0.0.1:{DEFAULT_BACKEND_PORT}"
    ensure_frontend_dependencies(FRONTEND_DIR)
    ensure_frontend_build(FRONTEND_DIR, backend_origin=backend_origin)

    # Start frontend (Next.js production)
    # next start honors PORT and HOSTNAME environment variables
    frontend_env = with_env(
        {
            "NODE_ENV": "production",
            "PORT": str(DEFAULT_FRONTEND_PORT),
            "HOSTNAME": DEFAULT_FRONTEND_HOST,
            "BACKEND_ORIGIN": backend_origin,
            "NEXT_TELEMETRY_DISABLED": "1",
        }
    )
    frontend_cmd = [NPM_CMD, "start"]
    start_process(
        frontend_cmd,
        FRONTEND_DIR,
        "Frontend",
        env=frontend_env,
        shell=(sys.platform == "win32"),  # nosec B604 - static command; Windows npm needs a shell
    )

    # Frontend readiness
    frontend_root_url = f"http://127.0.0.1:{DEFAULT_FRONTEND_PORT}/"
    wait_for_http_ready(frontend_root_url, timeout_seconds=120, name="Frontend")

    print("\n**************************************************")
    print("KB Dojo Services Running (Production)")
    print("**************************************************")
    print("URLs:")
    print(f"  • Backend API:        http://localhost:{DEFAULT_BACKEND_PORT}")
    print(f"  • Backend Health:     {backend_health_url}")
    print(f"  • Frontend UI:        http://localhost:{DEFAULT_FRONTEND_PORT}")
    print("\nPress Ctrl+C to stop.")
    print("**************************************************\n")

    # Wait for processes to exit (normally stays running until signal)
    exit_codes = []
    try:
        exit_codes = [(info["name"], info["process"].wait()) for info in processes]  # type: ignore[attr-defined]
    except KeyboardInterrupt:
        signal_handler(signal.SIGINT, None)
    finally:
        if exit_codes:
            print("\nProcesses exited:")
            for name, code in exit_codes:
                print(f"- {name}: Exit Code {code}")
        print("Run script finished.")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        # Ensure any started processes are terminated on early exits
        for info in processes:
            p = info["process"]
            if isinstance(p, subprocess.Popen):
                terminate_process(p, str(info.get("name", "process")))
        raise
    except Exception as e:
        print(f"Fatal error: {e}")
        for info in processes:
            p = info["process"]
            if isinstance(p, subprocess.Popen):
                terminate_process(p, str(info.get("name", "process")))
        sys.exit(1)
