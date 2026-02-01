#!/usr/bin/env python3
"""
Run the Mystery Box agency: Planner → Developer → Validator.

Produces: architecture, server development plan, client development plan,
and validator summary. Output is printed and saved to docs/agency_output.md.

Requires: .env with OPENAI_API_KEY and WORKSPACE_DIR.
"""
import os
import re
from pathlib import Path

# Load .env before other imports
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.sequential_workflow import SequentialWorkflow

from agency.agents import create_agency_agents
from agency.prompts import MYSTERY_BOX_SPEC


def _split_sections(markdown_text: str) -> tuple[dict[str, str], bool]:
    sections = {
        "Architecture": "",
        "Server development plan": "",
        "Client development plan": "",
    }
    pattern = r"^\s*##\s+(Architecture|Server development plan|Client development plan)\s*$"
    matches = list(re.finditer(pattern, markdown_text, flags=re.MULTILINE))
    if not matches:
        return sections, False
    for idx, match in enumerate(matches):
        title = match.group(1)
        start = match.end()
        end = matches[idx + 1].start() if idx + 1 < len(matches) else len(markdown_text)
        body = markdown_text[start:end].strip()
        sections[title] = f"## {title}\n{body}\n"
    return sections, True


def main() -> None:
    agents = create_agency_agents()
    workflow = SequentialWorkflow(
        name="MysteryBox-Agency",
        description="Planner → Developer → Validator for Mystery Box architecture and dev plans.",
        agents=agents,
        max_loops=1,
    )

    print("Running Mystery Box agency (Planner → Developer → Validator)...")
    print("Task: create architecture, server development plan, client development plan.\n")

    result = workflow.run(task=MYSTERY_BOX_SPEC)

    # result can be dict or str depending on output_type
    if isinstance(result, dict):
        output_text = result.get("output", result.get("result", str(result)))
    else:
        output_text = str(result)

    print("\n" + "=" * 60 + "\nAGENCY OUTPUT\n" + "=" * 60 + "\n")
    print(output_text)

    # Save to docs/architecture.md, docs/server-development-plan.md, docs/client-development-plan.md
    docs_dir = Path(__file__).resolve().parent.parent / "docs"
    docs_dir.mkdir(exist_ok=True)
    sections, has_splits = _split_sections(output_text)

    out_arch = docs_dir / "architecture.md"
    out_server = docs_dir / "server-development-plan.md"
    out_client = docs_dir / "client-development-plan.md"
    out_combined = docs_dir / "agency_output.md"

    out_combined.write_text(output_text, encoding="utf-8")

    out_arch.write_text(sections["Architecture"], encoding="utf-8")
    out_server.write_text(sections["Server development plan"], encoding="utf-8")
    out_client.write_text(sections["Client development plan"], encoding="utf-8")

    print("\nOutput saved to:")
    print(f"- {out_arch}")
    print(f"- {out_server}")
    print(f"- {out_client}")
    print(f"- {out_combined}")


if __name__ == "__main__":
    main()
