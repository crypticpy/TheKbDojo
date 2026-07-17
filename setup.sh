#!/bin/bash
# setup.sh - Installs all dependencies and hooks for Python backend and Node.js frontend.
# Run this script from the project root (./setup.sh).
# Make executable: chmod +x setup.sh

set -e  # Exit on any error

echo "==== [Python Backend] Installing runtime and dev requirements... ===="
pip install -r backend/requirements.txt

echo "==== [Python Backend] Installing extra dev/type tools... ===="
# Add types-* and dev tools to ensure best typing/linting
pip install black isort mypy ruff bandit types-requests types-PyYAML types-python-dateutil ty pre-commit types-pygments

echo "==== [Python Backend] Installing pre-commit hooks (for offline cache)... ===="
pre-commit install --install-hooks

echo "==== [Frontend] Installing Node.js dependencies... ===="
cd frontend
npm install

echo "==== [Frontend] Preparing git hooks for lint/format (husky)... ===="
npm run prepare

cd ..

echo "==== Setup complete! ===="