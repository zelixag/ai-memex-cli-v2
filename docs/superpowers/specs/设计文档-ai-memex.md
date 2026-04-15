# ai-memex CLI 设计文档

> 包名：`ai-memex-cli`
> 命令：`memex`
> 日期：2026-04-15

---

## 1. 愿景

一个用于构建和维护持久化 LLM wiki 的通用 CLI 工具。

灵感来自 Karpathy 的 [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) pattern（Vannevar Bush 的 Memex + LLM 维护），`memex` 为所有 agent（Claude Code、Codex、Cursor 等）提供**无状态原语**。CLI 不直接调用 LLM API（`distill` 除外，它通过 shell 调用 `claude -p` 作为编排器）。所有语义决策（ingest、cross-reference、综合分析）都交给 agent。

---

## 2. 架构

### 2.1 三层模型

```
┌─────────────────────────────────────────────────┐
│ Layer 3: Agent（Claude Code / 任意 LLM agent）    │
│  - ingest：理解 raw → 写入 wiki                  │
│  - 修正 lint 发现的问题                          │
│  - 维护项目级 AGENTS.md                          │
│  - 通过 Bash 调用 memex 命令                    │
└─────────────────────────────────────────────────┘
                      ↕（shell / JSON）
┌─────────────────────────────────────────────────┐
│ Layer 2: memex CLI                              │
│  无状态原语：init / distill / glob / ingest /    │
│  watch / inject / lint / search / new / log /   │
│  install-hooks / status                         │
│  不调 LLM API（distill/ingest 通过 claude -p）   │
└─────────────────────────────────────────────────┘
                      ↕（文件系统）
┌─────────────────────────────────────────────────┐
│ Layer 1: Vault（文件系统）                      │
│                                                 │
│  ~/.llmwiki/global/   ← CLI 主战场              │
│    ├── raw/                                     │
│    ├── wiki/                                    │
│    ├── AGENTS.md                                │
│    ├── index.md                                 │
│    └── log.md                                   │
│                                                 │
│  <project>/.llmwiki/local/  ← agent 投影副本    │
│    ├── wiki/     （glob 从 global 筛选的子集）   │
│    └── AGENTS.md （项目级，含 @include）         │
└─────────────────────────────────────────────────┘
```

### 2.2 核心原则

1. **CLI 管"机械正确性"，agent 管"语义正确性"**
2. **CLI 只管理 global vault**。local vault 是 `glob` 命令投影出的结果
3. **CLI 核心代码不调用 LLM API**。`distill` 通过 `claude -p` shell 执行；`ingest` 编排 `claude -p` 子进程
4. **Hooks 驱动闭环**。`memex install-hooks` 将 SessionStart（`glob`）和 SessionEnd（`distill`）注册到 Claude Code settings

### 2.3 数据流

```
agent 会话进行中
  │
  ▼ SessionEnd hook
memex distill <session.jsonl>  →  global/raw/sessions/session-YYYY-MM-DD.md
  │
  ▼ 用户触发 / watch 触发 / 手动
memex ingest <raw-file>  →  （shell claude -p，按 AGENTS.md schema 执行）
  → 更新 global/wiki/*.md、index.md、log.md
  │
  ▼ 定期 / 手动
memex lint --json  →  agent 消费报告，修正 wiki 问题
  │
  ▼ SessionStart hook
memex glob --project <cwd>  →  <project>/.llmwiki/local/wiki/
local AGENTS.md @include local wiki 页面
  │
  ▼ agent 带着精准上下文开始新会话
```

---

## 3. Vault 目录结构

### 3.1 Global Vault

```
~/.llmwiki/global/
├── .llmwiki/
│   ├── config.json          # CLI 配置
│   └── .gitignore
├── raw/                     # immutable 源文件
│   ├── personal/
│   ├── research/
│   ├── reading/
│   ├── team/
│   └── sessions/            # distill 产物
│       └── session-*.md
├── wiki/                    # agent 生成的 wiki 页面
│   ├── personal/
│   │   ├── entities/
│   │   ├── concepts/
│   │   ├── sources/
│   │   └── summaries/
│   ├── research/
│   ├── reading/
│   └── team/
├── AGENTS.md                # 【核心】LLM Wiki Schema
├── index.md                 # wiki 目录（agent ingest 时更新）
└── log.md                   # append-only 时间线
```

### 3.2 Local Vault

```
<project>/.llmwiki/local/
├── wiki/          ← glob 从 global 复制来的相关页面
└── AGENTS.md      ← 项目级 schema，含 @include
```

---

## 4. AGENTS.md Schema

### 4.1 Global AGENTS.md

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

### 4.2 @include 语法（Local AGENTS.md）

```markdown
## @include ../global/wiki/frontend-engineering-management.md
## @include ./wiki/session-2026-04-15.md
## @include ./wiki/*.md
```

`memex inject` 解析这些行，读取文件并拼接输出。

---

## 5. 命令参考

### 5.1 核心命令（MVP）

| 命令 | 调用方 | 说明 |
|------|--------|------|
| `memex init [--scope global\|local] [--scene ...]` | **user** | 初始化 vault + AGENTS.md 模板 |
| `memex distill <session.jsonl> [--out] [--no-llm]` | **SessionEnd hook / user** | 会话 JSONL → raw md（调 `claude -p`） |
| `memex ingest <raw-file\|--all> [--dry-run]` | **user / hook / watch** | 触发 agent 按 AGENTS.md ingest schema 处理 raw 文件 |
| `memex watch [--daemon]` | **user / daemon** | 监听 raw/ 目录，新文件自动触发 ingest |
| `memex glob --project <dir> [--keywords] [--max 30]` | **SessionStart hook / user** | 从 global 筛选相关页物化到 local vault |
| `memex inject [--keywords\|--task] [--format md\|json]` | **agent / user** | 显式输出 wiki 上下文到 stdout |
| `memex lint [--check ...] [--json]` | **agent / 周期 hook** | 扫描 wiki 健康状态，输出结构化报告 |
| `memex search <query> [--engine ripgrep\|qmd\|hybrid]` | **agent** | 搜索 wiki 页面 |
| `memex new <type> <name> --scene <scene>` | **agent** | 按 schema 模板生成空 wiki 页面 |
| `memex log <action> [--target] [--note]` | **agent** | 以规范格式追加到 log.md |
| `memex install-hooks [--events sessionstart,sessionend]` | **user** | 向 agent settings 注册 hook |

### 5.2 辅助命令

| 命令 | 调用方 | 说明 |
|------|--------|------|
| `memex status` | **user** | vault 概览：raw 待处理数 / wiki 页数 / orphan 数 |
| `memex link-check [--fix]` | **agent / user** | 校验 `[[links]]`，`--fix` 给出候选修复 |
| `memex index validate` | **agent** | 校验 index.md 是否覆盖所有 wiki 页面 |

---

## 6. 关键设计决策

### 6.1 Vault 解析策略

命令按以下顺序定位 vault：
1. `--vault <path>` 显式参数
2. 向上遍历找最近的 `.llmwiki/local`
3. 向上遍历找最近的 `.llmwiki/global`
4. Fallback：`~/.llmwiki/global`

### 6.2 CLI 与 Agent 的边界

- **CLI**：文件读写、图遍历、frontmatter 校验、关键词匹配、hook 注册
- **Agent**：语义理解、综合分析、矛盾检测、cross-reference 决策

### 6.3 Distill 实现

- 输入：Claude Code 会话 `.jsonl`
- 默认：shell `claude -p` + 压缩 prompt
- `--no-llm`：纯正则机械提取（去除 tool 噪音，保留 user/assistant 文本）

### 6.4 Ingest 实现

- `memex ingest` 不含 LLM 逻辑。它 shell `claude -p`，传入 raw 文件和 AGENTS.md schema，由 agent 完成具体工作
- `--dry-run`：只打印 prompt，不执行

### 6.5 Watch 实现

- 使用 `chokidar` 监听 `raw/`
- 新 `.md` 文件出现后 debounce 500ms，再触发 `memex ingest`
- `--daemon` 以后台进程运行，输出 pid 文件

### 6.6 搜索引擎策略

- **默认**：ripgrep（零依赖）
- **`--engine qmd`**：调用系统 `qmd` 二进制（可选 peer dependency）
- **`--engine hybrid`**：ripgrep + qmd 结果合并去重重排

### 6.7 Subtype 策略

Comparison、overview、synthesis 统一存在 `summaries/` 目录，通过 `subtype` frontmatter 字段区分。保持目录结构简单，`glob` 永远只处理 4 个固定桶。

---

## 7. 技术栈

| 类别 | 技术选型 |
|------|----------|
| 运行时 | Node.js 20+ |
| 语言 | TypeScript 5.4+ |
| 包管理 | pnpm |
| CLI 框架 | `cac` |
| 测试框架 | vitest |
| 核心依赖 | `cac` / `chokidar` / `gray-matter` / `picocolors` |
| 可选依赖 | `qmd`（hybrid 搜索引擎） |

---

## 8. MVP 验收标准

### 8.1 功能

- [ ] `memex init` 创建完整 global vault（含 raw/、wiki/、AGENTS.md、index.md、log.md）
- [ ] `memex init --scope local` 在项目内创建 local vault
- [ ] `memex distill <session.jsonl>` 输出到 `global/raw/sessions/`
- [ ] `memex distill --no-llm` 无 Claude Code CLI 时可降级运行
- [ ] `memex ingest <file>` shell `claude -p` 执行 ingest
- [ ] `memex watch` 监听 raw/ 并自动触发 ingest
- [ ] `memex glob --project .` 把相关页物化到 local vault
- [ ] `memex inject` 解析 `@include` 并输出拼接内容
- [ ] `memex lint --json` 输出结构化报告（orphans / broken links / frontmatter）
- [ ] `memex search` 返回候选页；`--engine qmd` 调用 qmd
- [ ] `memex new concept foo --scene research` 生成带 frontmatter 的模板
- [ ] `memex log ingest --target foo` 以规范格式追加到 `log.md`
- [ ] `memex install-hooks --agent claude-code` 正确写入 `~/.claude/settings.json`

### 8.2 鲁棒性

- [ ] 在 vault 外执行命令时 fallback 到 `~/.llmwiki/global`，不报错
- [ ] qmd 未安装时给出友好提示，不 panic
- [ ] `claude` 不存在时给出安装指引，不 panic

### 8.3 测试

- [ ] `src/core/` 模块 vitest 覆盖率 70%+
- [ ] `tests/fixtures/` 包含完整 mock vault

---

## 9. 路线图

### Phase 1 — MVP（本次实现）
上述所有命令。

### Phase 2 — 增强
- `memex sync`：local vault 改动反向合并回 global
- `memex archive`：自动归档 stale 页面
- `memex compare`：对比两篇 source 对同一 entity 的叙述差异
- Cursor / Windsurf / Codex hook 模板

### Phase 3 — 生态
- `memex ui`：TUI/本地浏览器看 wiki 图谱
- MCP adapter（如生态需要）
- git merge 冲突 helper for markdown wiki
