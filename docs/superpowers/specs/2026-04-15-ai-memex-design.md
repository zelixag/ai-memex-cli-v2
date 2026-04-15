# ai-memex CLI Design

> Package name: `ai-memex-cli`  
> CLI command: `memex`  
> Date: 2026-04-15

## Vision

A general-purpose CLI for building and maintaining persistent LLM wikis.

Inspired by Karpathy's [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) pattern (Bush's Memex + LLM maintenance), `memex` provides **stateless primitives** that any agent (Claude Code, Codex, Cursor, etc.) can invoke to operate on a wiki. The CLI does **not** call LLM APIs directly, except for the `distill` command which shells out to `claude -p` as an orchestrator. All semantic decisions (ingest, cross-referencing, synthesis) are left to the agent.

## Architecture

### Three Layers

```
┌─────────────────────────────────────────────────┐
│ Layer 3: Agent (Claude Code / any LLM agent)    │
│  - Ingest, write wiki pages, fix lint issues    │
│  - Update per-project AGENTS.md                 │
│  - Invoke memex commands via Bash               │
└─────────────────────────────────────────────────┘
                       ↕ (shell + JSON)
┌─────────────────────────────────────────────────┐
│ Layer 2: memex CLI                              │
│  - Stateless primitives: init / distill / glob  │
│    / ingest / watch / inject / lint / search    │
│    / new / log / install-hooks / status         │
│  - No LLM API calls except `claude -p` in       │
│    `distill` and optional `ingest` orchestration│
└─────────────────────────────────────────────────┘
                       ↕ (fs)
┌─────────────────────────────────────────────────┐
│ Layer 1: Vault (filesystem)                     │
│                                                 │
│  ~/.llmwiki/global/    ← CLI-managed source     │
│    ├── raw/                                      │
│    ├── wiki/                                     │
│    ├── AGENTS.md                                 │
│    ├── index.md                                  │
│    └── log.md                                    │
│                                                 │
│  <project>/.llmwiki/local/  ← agent projection  │
│    ├── wiki/    (subset globbed from global)    │
│    └── AGENTS.md  (project-level, @includes)    │
└─────────────────────────────────────────────────┘
```

### Core Principles

1. **CLI manages mechanical correctness; agent manages semantic correctness.**
2. **CLI only manages the global vault.** Local vaults are projections created by `glob`.
3. **No direct LLM API calls in CLI core.** `distill` shells to `claude -p`. `ingest` orchestrates `claude -p`.
4. **Hooks close the loop.** `memex install-hooks` registers SessionStart (`glob`) and SessionEnd (`distill`) hooks in Claude Code settings.

### Data Flow

```
agent session running
  │
  ▼ SessionEnd hook
memex distill <session.jsonl>  →  global/raw/session-YYYY-MM-DD.md
  │
  ▼ user trigger / watch / manual
memex ingest <raw-file>  →  (shells `claude -p` per AGENTS.md schema)
  → updates global/wiki/*.md, index.md, log.md
  │
  ▼ periodic / manual
memex lint --json  →  agent consumes report and fixes wiki
  │
  ▼ SessionStart hook
memex glob --project <cwd>  →  <project>/.llmwiki/local/wiki/
local AGENTS.md @includes local wiki pages
  │
  ▼ agent starts new session with precise context
```

## Vault Directory Structure

### Global Vault

```
~/.llmwiki/global/
├── .llmwiki/
│   ├── config.json
│   └── .gitignore
├── raw/
│   ├── personal/
│   ├── research/
│   ├── reading/
│   └── team/
├── wiki/
│   ├── personal/
│   │   ├── entities/
│   │   ├── concepts/
│   │   ├── sources/
│   │   └── summaries/
│   ├── research/
│   ├── reading/
│   └── team/
├── AGENTS.md
├── index.md
└── log.md
```

### Local Vault

```
<project>/.llmwiki/local/
├── wiki/          ← copied from global by `glob`
└── AGENTS.md      ← project-level schema with @includes
```

## AGENTS.md Schema

### Global AGENTS.md

```markdown
---
name: LLM Wiki
description: Personal/team knowledge base maintained by LLM agents
---

# LLM Wiki Schema

## Vault Structure

- `raw/` — immutable source documents
- `wiki/` — LLM-generated markdown pages
- `index.md` — catalog of all wiki pages
- `log.md` — append-only action log

## Scenes & Types

- **Scenes**: `personal` / `research` / `reading` / `team`
- **Types**: `entity` / `concept` / `source` / `summary`

## Workflows

### Ingest

When running `memex ingest <raw-file>`:

1. Read the raw source file
2. Identify the appropriate scene and type
3. Create or update entity/concept/source pages in `wiki/<scene>/`
4. If summary-worthy, create a `summary` page
5. Update `index.md` with new page entries
6. Append to `log.md`: `## [YYYY-MM-DD] ingest | <source-name>`
7. Do NOT modify `raw/` files

### Query

When answering questions:

1. Read `index.md` to find relevant pages
2. Drill into relevant pages
3. Synthesize answer with `[[page]]` citations
4. If answer is durable, file it as a new wiki page

### Lint

Run `memex lint --json`, then:

1. Review orphan pages (no inbound links)
2. Check for contradictions between pages
3. Flag stale claims superseded by newer sources
4. Find [[unresolved references]]
5. Suggest missing cross-references

## Page Format

### Entity frontmatter

```yaml
---
name: <name>
description: <one-line summary>
type: entity
scene: <scene>
tags: [tag1, tag2]
updated: YYYY-MM-DD
sources: [<source-page>]
---
```

### Concept frontmatter

```yaml
---
name: <name>
description: <one-line summary>
type: concept
scene: <scene>
tags: [tag1, tag2]
updated: YYYY-MM-DD
related: [[entity-name]], [[concept-name]]
sources: [<source-page>]
---
```

### Source frontmatter

```yaml
---
name: <name>
description: <one-line summary>
type: source
scene: <scene>
source-url: <url-or-path>
source-date: YYYY-MM-DD
ingested: YYYY-MM-DD
---
```

### Summary frontmatter

```yaml
---
name: <name>
description: <one-line summary>
type: summary
scene: <scene>
subtype: comparison | overview | synthesis
tags: [tag1, tag2]
updated: YYYY-MM-DD
sources: [<source1>, <source2>]
---
```

## Link Syntax

Use `[[page-name]]` for internal links.

## Naming Convention

- Files: kebab-case (e.g., `frontend-engineering-management.md`)
- Links: match filename without extension
```

### @include Syntax (Local AGENTS.md)

```markdown
## @include ../global/wiki/frontend-engineering-management.md
## @include ./wiki/session-2026-04-15.md
## @include ./wiki/*.md
```

`memex inject` parses these lines, reads files, and concatenates the output.

## Command Reference

### Core Commands (MVP)

| Command | Who Calls | Description |
|---------|-----------|-------------|
| `memex init [<path>] --scope global\|local --scene ...` | **user** | Initialize vault + AGENTS.md template |
| `memex distill <session.jsonl> [--out] [--no-llm]` | **SessionEnd hook / user** | Distill session JSONL to raw markdown (calls `claude -p`) |
| `memex ingest <raw-file\|--all> [--no-llm] [--dry-run]` | **user / hook / watch** | Orchestrate agent to ingest raw source into wiki |
| `memex watch [--path raw/] [--daemon]` | **user / daemon** | Watch raw/ for changes and auto-ingest |
| `memex glob --project <dir> [--into] [--keywords auto\|list] [--max 30]` | **SessionStart hook / user** | Project relevant global wiki pages into local vault |
| `memex inject --task <desc>\|--keywords <list> [--format md\|json] [--max-tokens N]` | **agent / user** | Explicitly output wiki context for agent consumption |
| `memex lint [--scene] [--check ...] [--json]` | **agent / periodic hook** | Scan wiki health and output structured report |
| `memex search <query> [--engine ripgrep\|qmd\|hybrid] [--semantic] [--json]` | **agent** | Search wiki pages |
| `memex new <entity\|concept\|source\|summary> <name> --scene` | **agent** | Scaffold a new wiki page from template |
| `memex log <action> [--target] [--note]` | **agent** | Append a formatted entry to `log.md` |
| `memex install-hooks [--agent claude-code] [--events sessionstart,sessionend]` | **user** | Install agent hooks |

### Utility Commands

| Command | Who Calls | Description |
|---------|-----------|-------------|
| `memex status` | **user** | Vault overview: pending raw, wiki count, orphans, recent ingests |
| `memex link-check [--fix]` | **agent / user** | Validate `[[links]]` and suggest fixes |
| `memex index validate` | **agent** | Check `index.md` coverage against actual wiki pages |

## Key Design Decisions

### 1. Vault Resolution

Commands resolve the vault in this order:
1. `--vault <path>` argument
2. Nearest `.llmwiki/local` (upward traversal)
3. Nearest `.llmwiki/global` (upward traversal)
4. Fallback: `~/.llmwiki/global`

### 2. CLI vs Agent Boundary

- **CLI**: file I/O, graph traversal, frontmatter validation, keyword matching, hook installation
- **Agent**: semantic understanding, synthesis, contradiction detection, cross-reference decisions

### 3. Distill

- Input: Claude Code session `.jsonl`
- Default: shell `claude -p` with a compression prompt
- `--no-llm`: regex-based mechanical extraction (removes tool noise, keeps user/assistant text)

### 4. Ingest

- `memex ingest` does not contain LLM logic. It shells `claude -p`, passes the raw file and AGENTS.md schema, and lets the agent do the work.
- `--dry-run`: prints the planned prompt without executing.

### 5. Watch

- Uses `chokidar` to watch `raw/`.
- New `.md` files trigger `memex ingest <file>` after debounce.
- `--daemon` runs as a background process with a pid file.

### 6. Search Engine

- **Default**: `ripgrep` (zero dependency)
- **`--engine qmd`**: delegates to system `qmd` binary (optional peer dependency)
- **`--engine hybrid`**: merges and reranks ripgrep + qmd results

### 7. Subtype Strategy

Comparison, overview, and synthesis are stored in `summaries/` with a `subtype` frontmatter field, keeping the directory structure simple and glob-friendly.

## Tech Stack

- **Runtime**: Node.js 20+
- **Language**: TypeScript 5.4+
- **Package Manager**: pnpm
- **CLI Framework**: `cac`
- **Testing**: vitest
- **Key Dependencies**:
  - `cac` — CLI parsing
  - `chokidar` — File watching
  - `gray-matter` — Frontmatter parsing
  - `picocolors` — Terminal colors
- **Optional Peer**: `qmd` — Hybrid markdown search engine

## MVP Acceptance Criteria

### Functional
- [ ] `memex init` creates a complete global vault with `raw/`, `wiki/`, `AGENTS.md`, `index.md`, `log.md`
- [ ] `memex init --scope local` creates a local vault inside a project
- [ ] `memex distill <session.jsonl>` outputs markdown to `global/raw/`
- [ ] `memex distill --no-llm` works without `claude` installed
- [ ] `memex ingest <file>` shells `claude -p` and updates wiki
- [ ] `memex watch` triggers ingest when new raw files appear
- [ ] `memex glob --project .` copies relevant pages to local vault
- [ ] `memex inject` parses `@include` and outputs concatenated content
- [ ] `memex lint --json` outputs structured reports (orphans, broken links, frontmatter)
- [ ] `memex search` returns candidates; `--engine qmd` delegates to qmd
- [ ] `memex new concept foo --scene research` generates a templated page
- [ ] `memex log ingest --target foo` appends to `log.md` in the correct format
- [ ] `memex install-hooks --agent claude-code` correctly modifies `~/.claude/settings.json`

### Robustness
- [ ] Commands outside any vault fall back to `~/.llmwiki/global` without error
- [ ] Missing optional dependencies (e.g., qmd) produce friendly install hints
- [ ] Missing `claude` binary produces a clear error with installation guidance

### Testing
- [ ] `core/` modules covered by vitest at 70%+
- [ ] `tests/fixtures/` contains a mock vault for integration testing

## Roadmap

### Phase 1 — MVP (this implementation)
All commands listed above.

### Phase 2 — Enhancements
- `memex sync` — two-way sync from local edits back to global vault
- `memex archive` — auto-archive stale pages
- `memex compare` — diff two sources on the same entity
- Hook templates for Cursor / Windsurf / Codex

### Phase 3 — Ecosystem
- `memex ui` — TUI / local web viewer for wiki graph
- MCP adapter (if ecosystem demands it)
- Git merge helpers for multi-user wikis
