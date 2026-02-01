#!/usr/bin/env python3
"""
Run the Validator separately for one or all parts. Reads the plan file(s)
and writes validation report(s).

Usage (from project root):
  python -m agency.run_validator --target architecture
  python -m agency.run_validator --target server
  python -m agency.run_validator --target client
  python -m agency.run_validator --all
"""
import argparse
from pathlib import Path

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

import os
if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.agent import Agent

from agency.agents import create_validator
from agency.prompts import (
    VALIDATOR_TASK_ARCHITECTURE,
    VALIDATOR_TASK_SERVER,
    VALIDATOR_TASK_CLIENT,
)

DOCS_DIR = Path(__file__).resolve().parent.parent / "docs"

TARGETS = {
    "architecture": (
        DOCS_DIR / "architecture.md",
        DOCS_DIR / "architecture-validation.md",
        VALIDATOR_TASK_ARCHITECTURE,
    ),
    "server": (
        DOCS_DIR / "server-development-plan.md",
        DOCS_DIR / "server-development-plan-validation.md",
        VALIDATOR_TASK_SERVER,
    ),
    "client": (
        DOCS_DIR / "client-development-plan.md",
        DOCS_DIR / "client-development-plan-validation.md",
        VALIDATOR_TASK_CLIENT,
    ),
}


def run_one(target: str) -> None:
    if target not in TARGETS:
        raise ValueError(f"Target must be one of: {list(TARGETS.keys())}")
    input_path, output_path, task_template = TARGETS[target]

    if not input_path.exists():
        print(f"Input file not found: {input_path}. Run the Planner first.")
        return

    content = input_path.read_text(encoding="utf-8")
    task = f"{task_template}\n\n---\n\n**Document to validate:**\n\n{content}"

    agent = create_validator()
    print(f"Validating {target} ({input_path.name})...")
    out = agent.run(task)

    if not out or not str(out).strip():
        print(f"Validator returned empty output for {target}.")
        return

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(str(out).strip(), encoding="utf-8")
    print(f"  Wrote {output_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Validator for architecture, server, or client plan.")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--target", choices=list(TARGETS.keys()), help="Validate this part only")
    group.add_argument("--all", action="store_true", help="Validate all three parts (architecture, server, client)")
    args = parser.parse_args()

    if args.all:
        for t in TARGETS:
            run_one(t)
    else:
        run_one(args.target)


if __name__ == "__main__":
    main()
