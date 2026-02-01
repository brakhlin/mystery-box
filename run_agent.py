#!/usr/bin/env python3
"""
Minimal Swarms agent – run this to verify your Mac + Python setup.
Requires: .env with OPENAI_API_KEY and WORKSPACE_DIR.
"""
import os

# Load .env if python-dotenv is installed
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# Set workspace for Swarms (default if not in .env)
if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.agent import Agent

def main():
    agent = Agent(
        agent_name="MisteryBox-Agent",
        system_prompt="You are a helpful assistant. Answer concisely.",
        max_loops=1,
        autosave=True,
        dashboard=False,
        verbose=True,
        saved_state_path="mistery_agent.json",
        model_name="gpt-4o-mini",
    )
    out = agent.run("Say hello in one short sentence and confirm you are running.")
    print(out)

if __name__ == "__main__":
    main()
