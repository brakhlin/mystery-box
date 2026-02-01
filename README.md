# MisteryBox – Agent Swarm (Python)

Python agent swarm project using the [Swarms](https://docs.swarms.world/) framework on macOS.

## Requirements

- **macOS** (Tahoe or any recent version)
- **Python 3.10+** (required – Swarms uses 3.10+ type syntax; 3.9 will fail). **Python 3.13** recommended.

### Installing Python 3.13 on Mac

**Option A – Installer from python.org (no Homebrew)**  
1. Go to [python.org/downloads](https://www.python.org/downloads/) and download the **macOS 64-bit universal2 installer** for **Python 3.13**.  
2. Run the installer.  
3. In Terminal, use that Python (often `python3.13`), e.g.:
   ```bash
   python3.13 -m venv .venv
   ```

**Option B – Homebrew**  
```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
# Then follow the PATH instructions it prints, then:
brew install python@3.13
```

## Setup

### 1. Create a virtual environment with Python 3.10+

If you previously used an older Python, remove the old venv and recreate with 3.13:

```bash
cd /Users/boris/Documents/Projects/Spiral/MisteryBox
rm -rf .venv
python3.13 -m venv .venv
source .venv/bin/activate
python --version           # should show 3.13.x
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and set:

- `OPENAI_API_KEY` – get one at [platform.openai.com](https://platform.openai.com/api-keys)
- `WORKSPACE_DIR=agent_workspace` (or another path; directory will be created if needed)

### 4. Run the example agent

```bash
python run_agent.py
```

### 5. Mystery Box agency (Planning, Validation, Development — separate runs)

**Planning** — run the Planner once; it produces three separate output files:

```bash
python run_planner.py
```

Output: `docs/architecture.md`, `docs/server-development-plan.md`, `docs/client-development-plan.md`.

**Validation** — run the Validator separately for each part (or all at once):

```bash
python run_validator.py --target architecture   # → docs/architecture-validation.md
python run_validator.py --target server        # → docs/server-development-plan-validation.md
python run_validator.py --target client        # → docs/client-development-plan-validation.md
python run_validator.py --all                  # run all three
```

**Development** — run the Developer separately; it reads the plan files and produces refined implementation-ready plans:

```bash
python run_developer.py
```

Output: `docs/server-development-plan-refined.md`, `docs/client-development-plan-refined.md`.

Typical order: **Planning** → **Validation** (per part or `--all`) → **Development** (optional refinement).

**Troubleshooting:** If `run_planner.py` prints "Planner returned empty output", the model may not support this task. Set `AGENCY_MODEL=gpt-4o-mini` or `AGENCY_MODEL=gpt-4o` in `.env` and try again. GPT‑5 models use the Responses API; this project now routes `gpt-5*` through Responses automatically.

## Project layout

- `requirements.txt` – Python dependencies (swarms, python-dotenv)
- `.env.example` – Template for API keys, `WORKSPACE_DIR`, `AGENCY_MODEL`
- `run_agent.py` – Minimal Swarms agent to verify setup
- `run_planner.py` – Planner only → architecture, server plan, client plan (3 files)
- `run_validator.py` – Validator only (per part: `--target architecture|server|client` or `--all`)
- `run_developer.py` – Developer only → refined server and client plans
- `run_agency.py` – Legacy: single sequential run (Planner → Developer → Validator)
- `agency/` – Agency module: `agents.py`, `prompts.py`, `run_planner.py`, `run_validator.py`, `run_developer.py`
- `docs/` – Plan outputs and validation reports
- `agent_workspace/` – Created at runtime (Swarms workspace)

## Links

- [Swarms quickstart](https://docs.swarms.world/en/latest/swarms/install/quickstart)
- [Swarms docs](https://docs.swarms.world/)
