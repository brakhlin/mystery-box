#!/usr/bin/env python3
"""
Short test: run a single Swarms Agent with AGENCY_MODEL on a simple prompt.
Use this to verify the model returns content (e.g. after empty agency output).

Usage (from project root):
  python test_agency_model.py
"""
import os

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

model_name = os.environ.get("AGENCY_MODEL", "gpt-4o-mini")
print(f"Using model: {model_name!r}")
print()

from swarms.structs.agent import Agent
from agency.llm_responses import ResponsesLLM

llm = (
    ResponsesLLM(model_name=model_name, system_prompt="You are a helpful assistant. Reply briefly.")
    if model_name.lower().startswith("gpt-5")
    else None
)

agent = Agent(
    agent_name="TestAgent",
    system_prompt="You are a helpful assistant. Reply briefly.",
    llm=llm,
    model_name=model_name,
    max_loops=1,
    autosave=False,
    dashboard=False,
    verbose=True,
)

task = "Reply with exactly one short sentence: 'The model is working.'"
print(f"Task: {task!r}")
print()
print("Running agent...")
out = agent.run(task)
print()
print("--- Result ---")
print(f"Type: {type(out).__name__}")
print(f"Length: {len(str(out)) if out is not None else 0}")
print(f"Content: {out!r}")
print("---")
if out and str(out).strip():
    print("OK: Model returned non-empty content.")
else:
    print("FAIL: Model returned empty or None.")
