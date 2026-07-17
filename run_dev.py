#!/usr/bin/env python3
"""
Script to concurrently launch backend (FastAPI/Uvicorn) and frontend (Next.js)
development servers for the KB Dojo project.

Press Ctrl+C to stop both servers.
"""

import os
import signal
import subprocess  # nosec B404 - dev launcher orchestrates local processes
import sys
import time
from pathlib import Path
from typing import Any


# --- Port checking helper ---------------------------------------------------
def ensure_port_free(port: int, name: str) -> None:
    """
    Ensure that *port* is available before starting a subprocess.
    If another process is listening, show the PID(s) and wait for the
    user to press Enter to terminate them (Ctrl-C to abort).
    """
    try:
        # lsof exits with non-zero when no matches → treat that as "port free"
        pids = (
            subprocess.check_output(  # nosec B603 B607 - fixed argv, local dev tooling
                ["lsof", "-t", f"-iTCP:{port}", "-sTCP:LISTEN"], text=True
            )
            .strip()
            .splitlines()
        )
    except subprocess.CalledProcessError:
        pids = []

    if pids:
        print(f"\n⚠️  {name} port {port} is in use by PID(s): {', '.join(pids)}")
        print("Press Enter to stop them and continue, or Ctrl+C to cancel.")
        input()
        for pid in pids:
            try:
                os.kill(int(pid), signal.SIGTERM)
                print(f"Sent SIGTERM to PID {pid}")
            except OSError as err:
                print(f"Cannot terminate PID {pid} with SIGTERM ({err}); trying SIGKILL.")
                try:
                    os.kill(int(pid), signal.SIGKILL)
                    print(f"Force-killed PID {pid}")
                except OSError as err2:
                    print(f"Failed to kill PID {pid}: {err2}")
        # Give the OS a moment to release the socket
        time.sleep(1)


# --- AI Provider Detection ---------------------------------------------------
def get_ai_provider_info():
    """
    Detect which AI provider is configured (OpenAI or Azure).
    Returns a tuple of (provider_name, details).
    """
    # Try to load from .env file
    env_file = Path(".env")
    env_vars = os.environ.copy()

    if env_file.exists():
        with open(env_file) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, value = line.split("=", 1)
                    env_vars[key.strip()] = value.strip()

    # Check if Azure AI is enabled
    use_azure = env_vars.get("USE_AZURE_AI", "false").lower() == "true"

    if use_azure:
        endpoint = env_vars.get("AZURE_OPENAI_ENDPOINT", "Not configured")
        gpt4o = env_vars.get("AZURE_DEPLOYMENT_GPT4O", "gpt-4o")
        gpt5 = env_vars.get("AZURE_DEPLOYMENT_GPT5", "gpt-5")
        return (
            "Azure AI",
            {
                "endpoint": endpoint,
                "models": f"{gpt4o}, {gpt5}",
                "api_version": env_vars.get("AZURE_OPENAI_API_VERSION", "preview"),
            },
        )
    else:
        has_key = "OPENAI_API_KEY" in env_vars
        return (
            "OpenAI",
            {
                "configured": "Yes" if has_key else "No API key found",
                "models": "gpt-4o, gpt-4, gpt-3.5-turbo",
            },
        )


# ---------------------------------------------------------------------------

# --- Configuration ---
BACKEND_DIR = "backend"
FRONTEND_DIR = "frontend"

# Ensure commands are appropriate for the OS
# Use 'python -m uvicorn' if 'uvicorn' isn't directly on PATH
BACKEND_CMD = [
    sys.executable,  # Use the current python interpreter
    "-m",
    "uvicorn",
    "app.main:app",
    "--host",
    "0.0.0.0",
    "--port",
    "8000",
    "--reload",
    "--ws",
    "websockets",  # Explicitly use websockets library
    # Removed --loop asyncio to allow uvloop which handles WebSockets better
]
# Use 'npm.cmd' on Windows if needed, otherwise 'npm'
NPM_CMD = "npm.cmd" if sys.platform == "win32" else "npm"
FRONTEND_CMD = [NPM_CMD, "run", "dev"]

# --- Process Management ---
processes: list[dict[str, Any]] = []


def signal_handler(_sig, _frame):
    """Handles SIGINT/SIGTERM to gracefully shut down child processes."""
    print("\nInterrupt received, terminating processes...")
    for p_info in processes:
        p = p_info["process"]
        proc_name = p_info["name"]
        if p.poll() is None:  # Check if process is still running
            print(f"Stopping {proc_name} (PID: {p.pid})...")
            try:
                # Send SIGINT (Ctrl+C) first for graceful shutdown
                # On Windows, SIGINT might not work as expected for batch scripts (like npm)
                # Terminate might be more effective, but less graceful.
                if sys.platform == "win32":
                    p.terminate()  # Sends TerminateProcess
                else:
                    p.send_signal(signal.SIGINT)

            except OSError as err:
                print(f"Could not send SIGINT/Terminate to {proc_name} (PID: {p.pid}): {err}")
                # Fallback to kill if signaling failed
                try:
                    p.kill()
                    print(f"Force killed {proc_name} (PID: {p.pid})")
                except OSError as err_kill:
                    print(f"Could not force kill {proc_name} (PID: {p.pid}): {err_kill}")

    # Allow time for cleanup
    time.sleep(2)

    # Final check and force kill if necessary
    for p_info in processes:
        p = p_info["process"]
        proc_name = p_info["name"]
        if p.poll() is None:
            print(f"{proc_name} (PID: {p.pid}) did not terminate gracefully, killing.")
            try:
                p.kill()
            except OSError as err_kill:
                print(f"Could not kill {proc_name} (PID: {p.pid}) after waiting: {err_kill}")

    print("All processes stopped.")
    sys.exit(0)


# Register signal handler for Ctrl+C and SIGTERM
signal.signal(signal.SIGINT, signal_handler)
signal.signal(signal.SIGTERM, signal_handler)

# --- Main Execution ---
try:
    # Show AI provider info upfront
    provider_name, provider_details = get_ai_provider_info()
    print("\n**************************************************")
    print(f"Starting KB Dojo with {provider_name}")
    if provider_name == "Azure AI":
        print(f"Endpoint: {provider_details['endpoint'].split('.')[0] + '...'}")
    print("**************************************************\n")

    # Ensure required ports are free
    ensure_port_free(8000, "Backend")
    ensure_port_free(3000, "Frontend")

    # Start Backend
    print(f"\n--- Starting Backend ('{' '.join(BACKEND_CMD)}') in ./{BACKEND_DIR} ---")
    backend_process = subprocess.Popen(  # nosec B603 - fixed argv, local dev tooling
        BACKEND_CMD,
        cwd=BACKEND_DIR,
        # Let output go directly to terminal
    )
    processes.append({"name": "Backend", "process": backend_process})
    print(f"Backend started (PID: {backend_process.pid})")
    time.sleep(1)  # Give backend a moment to start

    # Start Frontend
    print(f"\n--- Starting Frontend ('{' '.join(FRONTEND_CMD)}') in ./{FRONTEND_DIR} ---")
    frontend_process = subprocess.Popen(
        FRONTEND_CMD,
        cwd=FRONTEND_DIR,
        shell=(
            sys.platform == "win32"
        ),  # nosec B602 - static command; Windows needs a shell for npm.cmd
        # Let output go directly to terminal
    )
    processes.append({"name": "Frontend", "process": frontend_process})
    print(f"Frontend started (PID: {frontend_process.pid})")

    # Display AI provider information
    provider_name, provider_details = get_ai_provider_info()

    print("\n**************************************************")
    print("🚀 KB Dojo Development Servers Started")
    print("**************************************************")
    print(f"\n📡 AI Provider: {provider_name}")
    if provider_name == "Azure AI":
        print(f"   • Endpoint: {provider_details['endpoint']}")
        print(f"   • Models: {provider_details['models']}")
        print(f"   • API Version: {provider_details['api_version']}")
    else:
        print(f"   • Status: {provider_details['configured']}")
        print(f"   • Available Models: {provider_details['models']}")

    print("\n🌐 Server URLs:")
    print("   • Backend API: http://localhost:8000")
    print("   • Frontend UI: http://localhost:3000")
    print("   • API Docs: http://localhost:8000/docs")

    print("\n⚡ Press Ctrl+C in this terminal to stop both servers.")
    print("**************************************************\n")

    # Wait for processes to complete (they won't, normally, until interrupted)
    # This keeps the main script alive.
    exit_codes = [(p_info["name"], p_info["process"].wait()) for p_info in processes]
    print("\nProcesses exited:")
    for proc_name, code in exit_codes:
        print(f"- {proc_name}: Exit Code {code}")


except KeyboardInterrupt:
    # This block might not be reached if signal_handler exits, but included for safety
    print("\nKeyboardInterrupt caught in main block.")
    signal_handler(signal.SIGINT, None)

except (OSError, subprocess.SubprocessError) as err:
    print(f"\nAn error occurred launching processes: {err}")
    # Ensure processes are terminated on other errors
    signal_handler(signal.SIGTERM, None)

finally:
    print("\nRun script finished.")
