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

## Page Format

Use frontmatter on all wiki pages.
