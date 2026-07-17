#!/usr/bin/env python3
"""
Count lines of code in a project while excluding specified directories and files.
"""

import os
import sys
from collections import defaultdict
from pathlib import Path

# Directories to exclude
EXCLUDED_DIRS = {
    "node_modules",
    "venv",
    "__pycache__",
    ".git",
    ".cursor",
    "dist",
    "build",
    ".next",
    ".history",
}

# File extensions to exclude
EXCLUDED_EXTENSIONS = {
    ".min.js",
    ".min.css",
    ".lock",
    ".svg",
    ".ico",
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",
    ".ttf",
    ".woff",
    ".woff2",
    ".eot",
}

# Files to exclude by name
EXCLUDED_FILES = {
    "package-lock.json",
    ".DS_Store",
    ".gitignore",
    ".npmignore",
    ".eslintignore",
    ".prettierignore",
    ".cursorignore",
}

# Map file extensions to language
LANGUAGE_MAPPING = {
    ".py": "Python",
    ".js": "JavaScript",
    ".jsx": "JavaScript (JSX)",
    ".ts": "TypeScript",
    ".tsx": "TypeScript (TSX)",
    ".html": "HTML",
    ".css": "CSS",
    ".scss": "SCSS",
    ".json": "JSON",
    ".md": "Markdown",
    ".yml": "YAML",
    ".yaml": "YAML",
    ".sh": "Shell",
    ".sql": "SQL",
    ".txt": "Text",
    ".env": "Environment",
    ".config.js": "Config (JS)",
    ".Dockerfile": "Dockerfile",
    ".nix": "Nix",
}


def is_excluded(path, root):
    """Check if the file or directory should be excluded."""
    parts = Path(path).parts

    # Check if any part of the path is in EXCLUDED_DIRS
    if any(part in EXCLUDED_DIRS for part in parts):
        return True

    # Check if file name is in EXCLUDED_FILES
    if os.path.basename(path) in EXCLUDED_FILES:
        return True

    # Check if file extension is in EXCLUDED_EXTENSIONS
    if any(path.endswith(ext) for ext in EXCLUDED_EXTENSIONS):
        return True

    return False


def get_language(file_path):
    """Determine the language based on file extension."""
    # First check for exact match on more specific extensions
    for ext, lang in LANGUAGE_MAPPING.items():
        if file_path.endswith(ext):
            return lang

    # Get the file extension
    ext = os.path.splitext(file_path)[1]

    # Return the language or 'Other' if not found
    return LANGUAGE_MAPPING.get(ext, "Other")


def count_lines(directory="."):
    """Count lines of code in the project."""
    total_lines = 0
    language_counts: defaultdict[str, int] = defaultdict(int)
    language_files: defaultdict[str, int] = defaultdict(int)
    language_lines: defaultdict[str, int] = defaultdict(int)
    file_count = 0

    for root, dirs, files in os.walk(directory):
        # Remove excluded directories from dirs list (modifying in place to affect walk)
        dirs[:] = [d for d in dirs if d not in EXCLUDED_DIRS]

        for file in files:
            file_path = os.path.join(root, file)

            if is_excluded(file_path, root):
                continue

            try:
                with open(file_path, encoding="utf-8", errors="ignore") as f:
                    lines = f.readlines()
                    line_count = len(lines)

                    language = get_language(file_path)
                    language_counts[language] += 1
                    language_lines[language] += line_count

                    total_lines += line_count
                    file_count += 1

                    # Store the file for later reference
                    language_files[language] += 1
            except Exception as e:
                print(f"Error reading {file_path}: {e}")

    return {
        "total_lines": total_lines,
        "file_count": file_count,
        "language_counts": dict(language_counts),
        "language_files": dict(language_files),
        "language_lines": dict(language_lines),
    }


def print_summary(stats):
    """Print a summary of the line count statistics."""
    print("\n=== SOURCE CODE STATISTICS ===\n")
    print(f"Total files: {stats['file_count']}")
    print(f"Total lines of code: {stats['total_lines']}")
    print("\nBreakdown by language:")

    # Sort languages by line count (descending)
    sorted_languages = sorted(stats["language_lines"].items(), key=lambda x: x[1], reverse=True)

    # Calculate maximum lengths for formatting
    max_lang_len = max(len(lang) for lang, _ in sorted_languages) if sorted_languages else 0
    max_files_len = (
        len(str(max(stats["language_files"].values()))) if stats["language_files"] else 0
    )
    max_lines_len = (
        len(str(max(stats["language_lines"].values()))) if stats["language_lines"] else 0
    )

    # Print the header
    print(
        f"\n{'Language':<{max_lang_len+2}} {'Files':>{max_files_len+2}} {'Lines':>{max_lines_len+2}} {'Percentage':>10}"
    )
    print("-" * (max_lang_len + max_files_len + max_lines_len + 30))

    # Print each language's statistics
    for lang, lines in sorted_languages:
        files = stats["language_files"][lang]
        percentage = (lines / stats["total_lines"]) * 100 if stats["total_lines"] > 0 else 0
        print(
            f"{lang:<{max_lang_len+2}} {files:>{max_files_len+2}} {lines:>{max_lines_len+2}} {percentage:>9.2f}%"
        )


if __name__ == "__main__":
    target_dir = sys.argv[1] if len(sys.argv) > 1 else "."
    stats = count_lines(target_dir)
    print_summary(stats)
