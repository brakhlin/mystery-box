#!/usr/bin/env python3
"""
Run the Developer separately. Reads the plan files (architecture, server plan, client plan)
and produces refined implementation-ready server and client plans.

Usage (from project root):
  python -m agency.run_developer

Output:
  docs/server-development-plan-refined.md
  docs/client-development-plan-refined.md
"""
import os
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.agent import Agent

from agency.agents import create_developer
from agency.prompts import MYSTERY_BOX_SPEC

DOCS_DIR = Path(__file__).resolve().parent.parent / "docs"

DEVELOPER_TASK = """
You are running separately after Planning and Validation. You receive the current architecture and plans. Your job is to produce **refined, implementation-ready** server and client development plans.

Output exactly two sections with these headers so the output can be split into files:

## Server development plan (refined)
- For each of the seven services (Auth, Catalog, Unboxing, Inventory, Payments, Shipping, Notification): ### ServiceName Service, then #### Environment variables (Kubernetes), #### Main schema tables (Prisma), #### Development steps. Include concrete env var names, table/column names, numbered steps. Add phased rollout, API design, Redis/RabbitMQ, CI/CD, testing.

## Client development plan (refined)
- For each platform (Web, Android, iOS): ### Platform name, then #### Config / environment, #### Main screens or flows, #### Development steps. Add shared API integration, state management, release strategy, unboxing UX and trust.

Use the exact headers above. Be detailed so a developer can implement from these plans.
"""


def main() -> None:
    DOCS_DIR.mkdir(exist_ok=True)

    paths = [
        DOCS_DIR / "architecture.md",
        DOCS_DIR / "server-development-plan.md",
        DOCS_DIR / "client-development-plan.md",
    ]
    missing = [p for p in paths if not p.exists()]
    if missing:
        print("Missing input files. Run the Planner first:")
        for p in missing:
            print(f"  {p}")
        return

    architecture = paths[0].read_text(encoding="utf-8")
    server_plan = paths[1].read_text(encoding="utf-8")
    client_plan = paths[2].read_text(encoding="utf-8")

    task = f"""{MYSTERY_BOX_SPEC}

---

**Current architecture:**
{architecture}

---

**Current server development plan:**
{server_plan}

---

**Current client development plan:**
{client_plan}

---

{DEVELOPER_TASK}"""

    agent = create_developer()
    print("Running Developer (reads architecture + plans → refined server & client plans)...")
    out = agent.run(task)

    if not out or not str(out).strip():
        print("Developer returned empty output.")
        return

    text = str(out).strip()

    # Split by ## Server development plan (refined) and ## Client development plan (refined)
    server_header = "## Server development plan (refined)"
    client_header = "## Client development plan (refined)"

    server_path = DOCS_DIR / "server-development-plan-refined.md"
    client_path = DOCS_DIR / "client-development-plan-refined.md"

    if server_header in text:
        start = text.find(server_header) + len(server_header)
        if start < len(text) and text[start : start + 1] == "\n":
            start += 1
        end = text.find(client_header, start)
        if end == -1:
            end = len(text)
        server_content = f"# Server development plan (refined)\n\n{text[start:end].strip()}"
        server_path.write_text(server_content, encoding="utf-8")
        print(f"  Wrote {server_path}")

    if client_header in text:
        start = text.find(client_header) + len(client_header)
        if start < len(text) and text[start : start + 1] == "\n":
            start += 1
        client_content = f"# Client development plan (refined)\n\n{text[start:].strip()}"
        client_path.write_text(client_content, encoding="utf-8")
        print(f"  Wrote {client_path}")

    if server_header not in text and client_header not in text:
        # Fallback: write full output to a single file
        (DOCS_DIR / "developer-output.md").write_text(text, encoding="utf-8")
        print("  Wrote docs/developer-output.md (could not split into server/client)")


if __name__ == "__main__":
    main()
