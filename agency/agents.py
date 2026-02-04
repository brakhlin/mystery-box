"""
Mystery Box agency: Planner, Developer, Validator agents.
"""
import os

# Load .env before importing swarms (for OPENAI_API_KEY, WORKSPACE_DIR)
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

if not os.environ.get("WORKSPACE_DIR"):
    os.environ["WORKSPACE_DIR"] = "agent_workspace"

from swarms.structs.agent import Agent

from .llm_responses import ResponsesLLM

from .prompts import (
    PLANNER_SYSTEM_PROMPT,
    DEVELOPER_SYSTEM_PROMPT,
    VALIDATOR_SYSTEM_PROMPT,
    REVIEWER_SYSTEM_PROMPT,
)

DEFAULT_MODEL = os.environ.get("AGENCY_MODEL", "gpt-5.2")
PLANNER_MODEL = os.environ.get("AGENCY_PLANNER_MODEL", DEFAULT_MODEL)
DEVELOPER_MODEL = os.environ.get("AGENCY_DEVELOPER_MODEL", DEFAULT_MODEL)
VALIDATOR_MODEL = os.environ.get("AGENCY_VALIDATOR_MODEL", DEFAULT_MODEL)
REVIEWER_MODEL = os.environ.get("AGENCY_REVIEWER_MODEL", DEFAULT_MODEL)
MAX_LOOPS = 1


def _use_responses_api(model_name: str) -> bool:
    return model_name.lower().startswith("gpt-5")


def _maybe_responses_llm(system_prompt: str, model_name: str) -> ResponsesLLM | None:
    if _use_responses_api(model_name):
        return ResponsesLLM(
            model_name=model_name,
            system_prompt=system_prompt,
            temperature=None,
            max_output_tokens=4096,
        )
    return None


def create_planner() -> Agent:
    """Planner agent: produces high-level architecture from the product spec.
    Uses output_type='last' so a single run returns the assistant message content
    (default 'str-all-except-first' would return empty when there are only 2 messages)."""
    llm = _maybe_responses_llm(PLANNER_SYSTEM_PROMPT, PLANNER_MODEL)
    return Agent(
        agent_name="Planner",
        system_prompt=PLANNER_SYSTEM_PROMPT,
        llm=llm,
        model_name=PLANNER_MODEL,
        max_loops=MAX_LOOPS,
        autosave=True,
        dashboard=False,
        verbose=True,
        saved_state_path="agency_planner.json",
        output_type="last",
    )


def create_developer() -> Agent:
    """Developer agent: produces server and client development plans from the architecture."""
    llm = _maybe_responses_llm(DEVELOPER_SYSTEM_PROMPT, DEVELOPER_MODEL)
    return Agent(
        agent_name="Developer",
        system_prompt=DEVELOPER_SYSTEM_PROMPT,
        llm=llm,
        model_name=DEVELOPER_MODEL,
        max_loops=MAX_LOOPS,
        autosave=True,
        dashboard=False,
        verbose=True,
        saved_state_path="agency_developer.json",
    )


def create_validator() -> Agent:
    """Validator agent: reviews architecture and plans, adds summary and suggestions."""
    llm = _maybe_responses_llm(VALIDATOR_SYSTEM_PROMPT, VALIDATOR_MODEL)
    return Agent(
        agent_name="Validator",
        system_prompt=VALIDATOR_SYSTEM_PROMPT,
        llm=llm,
        model_name=VALIDATOR_MODEL,
        max_loops=MAX_LOOPS,
        autosave=True,
        dashboard=False,
        verbose=True,
        saved_state_path="agency_validator.json",
    )


def create_reviewer() -> Agent:
    """Reviewer agent: produces review reports for architecture/client/server plans."""
    llm = _maybe_responses_llm(REVIEWER_SYSTEM_PROMPT, REVIEWER_MODEL)
    return Agent(
        agent_name="Reviewer",
        system_prompt=REVIEWER_SYSTEM_PROMPT,
        llm=llm,
        model_name=REVIEWER_MODEL,
        temperature=0.2,
        top_p=None,
        max_loops=MAX_LOOPS,
        autosave=True,
        dashboard=False,
        verbose=True,
        saved_state_path="agency_reviewer.json",
    )


def create_agency_agents() -> list[Agent]:
    """Return [Planner, Developer, Validator] for use in SequentialWorkflow."""
    return [
        create_planner(),
        create_developer(),
        create_validator(),
    ]
