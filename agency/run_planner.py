#!/usr/bin/env python3
"""
Run the Planner only. Produces three separate output files:
  docs/architecture.md
  docs/server-development-plan.md
  docs/client-development-plan.md

Usage (from project root):
  python -m agency.run_planner
  python -m agency.run_planner --target architecture
"""
import argparse
import os
import re
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.agent import Agent

from agency.agents import create_planner
from agency.prompts import MYSTERY_BOX_SPEC, PLANNER_TASK

DOCS_DIR = Path(__file__).resolve().parent.parent / "docs"

SECTION_HEADERS = [
    "## Architecture",
    "## Server development plan",
    "## Client development plan",
]


def split_into_sections(text: str) -> dict[str, str]:
    """Split planner output by section headers. Returns dict: section_header -> content (without header)."""
    text = text.strip()
    # Normalize: ## Server Development Plan -> ## Server development plan
    for h in SECTION_HEADERS:
        if "development plan" in h.lower():
            text = re.sub(r"##\s*Server\s+[Dd]evelopment\s+[Pp]lan", "## Server development plan", text, count=1)
            text = re.sub(r"##\s*Client\s+[Dd]evelopment\s+[Pp]lan", "## Client development plan", text, count=1)
    result = {}
    for i, header in enumerate(SECTION_HEADERS):
        start = text.find(header)
        if start == -1:
            result[header] = ""
            continue
        # Content starts after this header (after newline)
        content_start = start + len(header)
        if content_start < len(text) and text[content_start : content_start + 1] == "\n":
            content_start += 1
        # Find next section
        next_start = len(text)
        for j, other in enumerate(SECTION_HEADERS):
            if other == header:
                continue
            pos = text.find(other, content_start)
            if pos != -1 and pos < next_start:
                next_start = pos
        result[header] = text[content_start:next_start].strip()
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Planner and write output files.")
    parser.add_argument(
        "--target",
        choices=["architecture", "server", "client", "all"],
        default="all",
        help="Generate only architecture, server, client, or all sections (default: all).",
    )
    args = parser.parse_args()

    DOCS_DIR.mkdir(exist_ok=True)

    task = MYSTERY_BOX_SPEC.strip() + "\n\n" + PLANNER_TASK.strip()
    agent = create_planner()

    print("Running Planner (single run → three output files)...")
    out = agent.run(task)

    # Fallback: get last assistant message from conversation (Swarms may return empty for single-run with some output_type)
    if not out or not str(out).strip():
        try:
            hist = getattr(agent, "short_memory", None)
            if hist is not None:
                messages = getattr(hist, "conversation_history", None) or getattr(hist, "messages", [])
                if len(messages) >= 2:
                    last = messages[-1]
                    c = last.get("content", "") if isinstance(last, dict) else ""
                    if c and str(c).strip():
                        out = c
        except Exception:
            pass

    if not out or not str(out).strip():
        print(
            "Planner returned empty output. Check OPENAI_API_KEY, AGENCY_MODEL (e.g. gpt-4o or gpt-4o-mini), and prompts."
        )
        return

    text = str(out).strip()
    # Normalize header casing for split (e.g. "## Server Development Plan" -> "## Server development plan")
    for h in SECTION_HEADERS:
        # Match ## Something with flexible casing for "development plan"
        pattern = re.compile(re.escape(h).replace("development plan", r"[Dd]evelopment [Pp]lan"), re.IGNORECASE)
        if pattern.search(text) and h not in text:
            text = pattern.sub(h, text, count=1)

    sections = split_into_sections(text)

    files = [
        ("## Architecture", DOCS_DIR / "architecture.md"),
        ("## Server development plan", DOCS_DIR / "server-development-plan.md"),
        ("## Client development plan", DOCS_DIR / "client-development-plan.md"),
    ]

    if args.target == "architecture":
        files = [("## Architecture", DOCS_DIR / "architecture.md")]
    elif args.target == "server":
        files = [("## Server development plan", DOCS_DIR / "server-development-plan.md")]
    elif args.target == "client":
        files = [("## Client development plan", DOCS_DIR / "client-development-plan.md")]

    for header, path in files:
        content = sections.get(header, "").strip()
        if not content:
            content = f"# {header.lstrip('#')}\n\n(Planner did not produce this section; re-run or check output.)"
        else:
            content = f"# {header.lstrip('#')}\n\n{content}"
        path.write_text(content, encoding="utf-8")
        print(f"  Wrote {path}")

    print("Done. Run validation separately: python -m agency.run_validator --target architecture|server|client")


if __name__ == "__main__":
    main()
