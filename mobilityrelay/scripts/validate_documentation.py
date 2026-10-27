#!/usr/bin/env python3
"""Check that relative links in the project's Markdown documentation resolve.

MobilityRelay's README files link to many local documents (``docs/*.md``,
migrations, test files, the original prototype). When a file is renamed or a
heading changes, those links break silently on GitHub. This script finds them.

What it does
------------
1. Locates the repository root (the nearest parent directory containing
   ``.git``) and, unless files are given on the command line, checks the
   repository ``README.md`` and the application's ``mobilityrelay/README.md``.
2. Extracts link targets from inline links and images (``[text](target)``),
   reference definitions (``[id]: target``) and HTML ``href``/``src``
   attributes, skipping fenced code blocks and inline code.
3. Ignores external URLs (``https:``, ``mailto:``, protocol-relative ``//``).
4. Resolves each local target relative to the Markdown file (or to the
   repository root when it starts with ``/``, as GitHub does), decoding
   URL-encoded characters such as ``%20``.
5. Checks that the file or directory exists and, for ``#anchors`` pointing
   into a Markdown file, that a matching heading exists (GitHub slug rules).
6. Prints a readable report and exits with status 1 if anything is broken,
   0 if every link resolves, or 2 on a usage error.

This is a development utility only. It uses the Python standard library
(Python 3.10+) and plays no part in the application or its matching engine,
which are written in TypeScript.

Usage
-----
    python3 scripts/validate_documentation.py              # default READMEs
    python3 scripts/validate_documentation.py docs/*.md    # specific files
    python3 scripts/validate_documentation.py --all        # every tracked .md
"""

from __future__ import annotations

import argparse
import re
import subprocess
import sys
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import unquote

# A scheme such as "https:" or "mailto:" (RFC 3986), or a protocol-relative "//".
EXTERNAL_RE = re.compile(r"^(?:[a-zA-Z][a-zA-Z0-9+.\-]*:|//)")

# Inline link or image: [text](target "optional title"). The text part allows
# one level of nested brackets, e.g. [![badge](img)](link).
INLINE_LINK_RE = re.compile(
    r"!?\[((?:[^\[\]]|\[[^\[\]]*\])*)\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:\"[^\"]*\"|'[^']*'|\([^)]*\)))?\s*\)"
)
# Reference-style definition at the start of a line: [id]: target "title"
REFERENCE_DEF_RE = re.compile(r"^\s{0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)")
# HTML attributes inside raw HTML blocks: href="..." or src="..."
HTML_ATTR_RE = re.compile(r"\b(?:href|src)\s*=\s*(\"[^\"]*\"|'[^']*')", re.IGNORECASE)
# Fenced code block delimiters (``` or ~~~).
FENCE_RE = re.compile(r"^\s{0,3}(`{3,}|~{3,})")
# Inline code spans, removed before link extraction.
INLINE_CODE_RE = re.compile(r"(`+)(?:(?!\1).)+?\1")
# ATX headings: "# Title" ... "###### Title".
HEADING_RE = re.compile(r"^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$")
# Explicit HTML anchors: <a id="x"> or <a name="x">.
HTML_ANCHOR_RE = re.compile(r"<a\s+[^>]*\b(?:id|name)\s*=\s*[\"']([^\"']+)[\"']", re.IGNORECASE)


@dataclass(frozen=True)
class Link:
    """A link target found in a Markdown file."""

    source: Path  # Markdown file containing the link
    line: int  # 1-based line number
    target: str  # raw target as written


@dataclass(frozen=True)
class Problem:
    """A link that does not resolve, with a human-readable reason."""

    link: Link
    reason: str


def find_repo_root(start: Path) -> Path:
    """Return the nearest directory at or above ``start`` that contains ``.git``.

    Falls back to ``start`` itself when no repository is found, so the script
    still works on an exported copy of the files.
    """
    start = start.resolve()
    for candidate in (start, *start.parents):
        if (candidate / ".git").exists():
            return candidate
    return start


def default_documents(root: Path) -> list[Path]:
    """The README files checked when no paths are given."""
    candidates = [root / "README.md", root / "mobilityrelay" / "README.md"]
    return [p for p in candidates if p.is_file()]


def tracked_markdown(root: Path) -> list[Path]:
    """Every Markdown file tracked by git (falls back to a filesystem walk)."""
    try:
        out = subprocess.run(
            ["git", "-C", str(root), "ls-files", "*.md"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout
        return [root / line for line in out.splitlines() if line.strip()]
    except (OSError, subprocess.CalledProcessError):
        skip = {"node_modules", ".git", ".next"}
        return [p for p in root.rglob("*.md") if not skip.intersection(p.parts)]


def _clean_target(raw: str) -> str:
    """Strip angle brackets or quotes that wrap a link target."""
    raw = raw.strip()
    if len(raw) >= 2 and raw[0] in "<\"'" and raw[-1] in ">\"'":
        raw = raw[1:-1]
    return raw.strip()


def extract_links(path: Path, text: str) -> list[Link]:
    """Return every link target in ``text``, ignoring code blocks and code spans."""
    links: list[Link] = []
    fence: str | None = None
    for number, line in enumerate(text.splitlines(), start=1):
        match = FENCE_RE.match(line)
        if match:
            marker = match.group(1)
            if fence is None:
                fence = marker[0] * 3
            elif marker.startswith(fence):
                fence = None
            continue
        if fence is not None:
            continue
        visible = INLINE_CODE_RE.sub("", line)
        targets: list[str] = []
        for m in INLINE_LINK_RE.finditer(visible):
            targets.append(m.group(2))
            # An image nested in the link text, e.g. [![alt](img.png)](page.md).
            targets.extend(inner.group(2) for inner in INLINE_LINK_RE.finditer(m.group(1)))
        ref = REFERENCE_DEF_RE.match(visible)
        if ref:
            targets.append(ref.group(1))
        targets.extend(m.group(1) for m in HTML_ATTR_RE.finditer(visible))
        for raw in targets:
            target = _clean_target(raw)
            if target:
                links.append(Link(path, number, target))
    return links


def github_slug(heading: str) -> str:
    """Approximate GitHub's heading-anchor algorithm.

    Lower-case, drop Markdown/HTML markup and punctuation (keeping letters,
    digits, spaces, hyphens and underscores), then turn spaces into hyphens.
    """
    text = re.sub(r"<[^>]+>", "", heading)  # inline HTML
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)  # links -> their text
    text = text.replace("`", "").lower()
    kept = []
    for ch in text:
        category = unicodedata.category(ch)
        if ch in " -_" or category.startswith("L") or category.startswith("N"):
            kept.append(ch)
    return "".join(kept).replace(" ", "-")


def anchors_in(text: str) -> set[str]:
    """All anchors GitHub would generate for headings in ``text``, plus explicit ones."""
    anchors: set[str] = set()
    counts: dict[str, int] = {}
    fence: str | None = None
    for line in text.splitlines():
        match = FENCE_RE.match(line)
        if match:
            marker = match.group(1)
            if fence is None:
                fence = marker[0] * 3
            elif marker.startswith(fence):
                fence = None
            continue
        if fence is not None:
            continue
        heading = HEADING_RE.match(line)
        if heading:
            slug = github_slug(heading.group(1))
            seen = counts.get(slug, 0)
            anchors.add(slug if seen == 0 else f"{slug}-{seen}")
            counts[slug] = seen + 1
        anchors.update(m.group(1) for m in HTML_ANCHOR_RE.finditer(line))
    return anchors


def check_link(link: Link, root: Path, anchor_cache: dict[Path, set[str]]) -> Problem | None:
    """Return a Problem if ``link`` is a local link that does not resolve, else None."""
    target = link.target
    if EXTERNAL_RE.match(target):
        return None  # external URL: not checked (no network access needed)

    path_part, _, fragment = target.partition("#")
    path_part = path_part.split("?", 1)[0]
    path_part = unquote(path_part)
    fragment = unquote(fragment)

    if not path_part:
        destination = link.source  # "#anchor" points into the same file
    elif path_part.startswith("/"):
        destination = root / path_part.lstrip("/")  # GitHub: repository-root relative
    else:
        destination = link.source.parent / path_part

    destination = destination.resolve()
    try:
        destination.relative_to(root)
    except ValueError:
        return Problem(link, "points outside the repository")
    if not destination.exists():
        shown = destination.relative_to(root).as_posix()
        return Problem(link, f"file not found: {shown}")

    if fragment and destination.is_file() and destination.suffix.lower() == ".md":
        if destination not in anchor_cache:
            anchor_cache[destination] = anchors_in(destination.read_text(encoding="utf-8"))
        if fragment.lower() not in anchor_cache[destination]:
            return Problem(link, f"no heading for anchor #{fragment}")
    return None


def validate(documents: list[Path], root: Path) -> tuple[int, int, list[Problem]]:
    """Check every document. Returns (local links checked, external skipped, problems)."""
    local = external = 0
    problems: list[Problem] = []
    anchor_cache: dict[Path, set[str]] = {}
    for doc in documents:
        text = doc.read_text(encoding="utf-8")
        anchor_cache.setdefault(doc.resolve(), anchors_in(text))
        for link in extract_links(doc.resolve(), text):
            if EXTERNAL_RE.match(link.target):
                external += 1
                continue
            local += 1
            problem = check_link(link, root, anchor_cache)
            if problem:
                problems.append(problem)
    return local, external, problems


def _display(path: Path, root: Path) -> str:
    """Show ``path`` relative to the repository root when possible."""
    try:
        return path.resolve().relative_to(root).as_posix()
    except ValueError:
        return str(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check relative links in Markdown documentation.")
    parser.add_argument("files", nargs="*", type=Path, help="Markdown files (default: the README files)")
    parser.add_argument("--all", action="store_true", help="check every Markdown file tracked by git")
    parser.add_argument("--root", type=Path, help="repository root (default: found from this script)")
    args = parser.parse_args(argv)

    root = (args.root or find_repo_root(Path(__file__).parent)).resolve()
    if args.all:
        documents = tracked_markdown(root)
    elif args.files:
        documents = [f.resolve() for f in args.files]
    else:
        documents = default_documents(root)

    missing = [d for d in documents if not d.is_file()]
    if missing or not documents:
        for d in missing:
            print(f"error: not a file: {d}", file=sys.stderr)
        if not documents:
            print(f"error: no Markdown files found under {root}", file=sys.stderr)
        return 2

    local, external, problems = validate(documents, root)

    print(f"Repository: {root}")
    for doc in documents:
        print(f"  checked {_display(doc, root)}")
    print(f"Local links: {local} checked, {local - len(problems)} OK, {len(problems)} broken")
    print(f"External links: {external} skipped (not fetched)")
    if problems:
        print("\nBroken links:")
        for p in problems:
            where = _display(p.link.source, root)
            print(f"  {where}:{p.link.line}  {p.link.target}\n      -> {p.reason}")
        return 1
    print("All local links resolve.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
