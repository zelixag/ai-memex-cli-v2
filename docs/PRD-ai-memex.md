# ai-memex 产品需求文档（PRD）

> 包名：`ai-memex-cli`
> 命令：`memex`
> 版本：v0.1.0 MVP
> 日期：2026-04-15

---

## 1. 产品背景

### 1.1 问题

LLM agent（Claude Code、Codex、Cursor 等）每次新对话都是从零开始，没有持久记忆。即使传入 memory 文件，agent 也只是在会话开始时读一遍，无法积累跨项目的领域知识。

同时，agent 与用户的对话中经常产生高价值的洞察、最佳实践、项目决策，但这些内容随着会话结束就消失了。

### 1.2 机会

灵感来自 Karpathy 的 [LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) pattern。Vannevar Bush 在 1945 年提出 Memex 概念——个人化的知识存储与关联检索。他的愿景缺少一个关键环节：**维护**。LLM 恰好填补了这个空白——LLM 不厌倦重复性工作，能够跨文件维护一致性。

### 1.3 核心产品目标

1. **为 LLM agent 提供持久领域记忆** — 不依赖每次会话从零读 memory cache，而是在 global wiki 中积累跨项目的领域知识
2. **从对话中蒸馏最佳实践** — 把 agent 会话中有价值的洞察提炼为可复用的知识页
3. **精准注入上下文** — 每次对话开始时，只注入当前项目相关的 wiki 内容，节省 token 且上下文更精准

---

## 2. 目标用户

### 2.1 主要用户

- **个人用户**（你）：在多个项目中使用 Claude Code，希望有一个跨项目的个人知识库
- **开发者团队**：希望在团队内共享项目上下文、最佳实践、决策历史

### 2.2 使用场景

| 用户 | 场景 | 解决的问题 |
|------|------|-----------|
| 个人开发者 | 用 Claude Code 写 React 项目，wiki 里有前端知识 | 不需要每次重述前端背景 |
| 个人开发者 | 新项目启动，glob 相关 wiki 到 local vault | 开箱即有精准上下文 |
| 个人开发者 | 会话结束，SessionEnd hook distill 会话 | 对话精华不丢失 |
| 团队成员 | 接手他人项目，读 local wiki 了解背景 | 不需要逐个问人 |
| 个人开发者 | 定期 lint wiki，agent 修正 | wiki 始终保持健康 |

---

## 3. 产品架构

### 3.1 三层模型

```
┌──────────────────────────────────────┐
│ Layer 3: Agent（Claude Code 等）       │
│ • ingest（理解 raw → wiki）           │
│ • 修正 lint 问题                      │
│ • 维护 AGENTS.md                      │
└──────────────────────────────────────┘
                    ↕ Bash / JSON
┌──────────────────────────────────────┐
│ Layer 2: memex CLI（纯机械操作）      │
│ • init / distill / glob / inject      │
│ • watch / lint / search / new / log   │
│ • install-hooks                       │
│ • 不调 LLM API（distill 可选 claude -p）│
└──────────────────────────────────────┘
                    ↕ 文件系统
┌──────────────────────────────────────┐
│ Layer 1: Vault                        │
│ Global: ~/.llmwiki/global/            │
│   raw/  ← immutable 源                │
│   wiki/ ← agent 写的 wiki 页           │
│   AGENTS.md ← schema 定义              │
│   index.md / log.md                   │
│                                      │
│ Local: <project>/.llmwiki/local/      │
│   wiki/ ← glob 投影子集               │
│   AGENTS.md ← 项目级，含 @include     │
└──────────────────────────────────────┘
```

### 3.2 关键设计原则

**CLI 管"能不能"（机械正确性），Agent 管"对不对"（语义正确性）。**

- CLI 只做文件操作、图遍历、frontmatter 校验、关键词匹配
- Agent 负责理解语义、更新 wiki 页面、维护 cross-reference、检测矛盾
- CLI 永远不自己改 wiki 页面内容

### 3.3 为什么不用 MCP

MCP 会把 CLI 绑定到 Claude Code 生态。但这个工具面向所有 LLM agent（Codex、Cursor、Windsurf 等），CLI 通过 shell 调用是最通用的方式。如果未来 Claude Code 原生支持 MCP，再加一层 adapter 成本极低。

---

## 4. 功能详情

### 4.1 核心命令

#### memex init
- **调用方**：用户（一次性）
- **作用**：在 `~/.llmwiki/global/` 或 `<project>/.llmwiki/local/` 创建 vault 目录结构 + AGENTS.md 模板 + index.md + log.md
- **输出**：`raw/personal|research|reading|team/` + `wiki/personal|research|reading|team/entities|concepts|sources|summaries/`

#### memex distill
- **调用方**：SessionEnd hook / 用户
- **作用**：读 Claude Code 会话 `.jsonl`，转换为 `global/raw/sessions/session-YYYY-MM-DD.md`
- **实现**：默认 shell `claude -p` 蒸馏（压缩对话、保留决策）；`--no-llm` 纯机械提取
- **降级**：无 Claude Code CLI 时可降级

#### memex ingest
- **调用方**：用户 / hook / watch 触发
- **作用**：触发 agent 按 AGENTS.md 的 ingest schema 处理 `global/raw/` 中的文件
- **实现**：CLI shell `claude -p`，把 raw 文件 + AGENTS.md 传给子进程，agent 自主决定更新哪些 wiki 页面
- **注意**：CLI 不改 wiki 内容，内容由 agent 决定

#### memex watch
- **调用方**：用户 / daemon
- **作用**：监听 `global/raw/`，新 md 文件出现时自动触发 `ingest`（debounce 500ms）
- **模式**：`--daemon` 后台运行；前台运行时 Ctrl+C 停止

#### memex glob
- **调用方**：SessionStart hook / 用户
- **作用**：从 global wiki 按关键词相关性筛选页面，物化到 `<project>/.llmwiki/local/wiki/`
- **关键词**：默认从 `package.json` / `README.md` / 项目 `AGENTS.md` 自动提取；`--keywords` 手动指定
- **物化**：默认硬复制；`--mode link` 可选符号链接

#### memex inject
- **调用方**：agent / 用户
- **作用**：解析项目 `AGENTS.md` 里的 `@include` 行，读取对应 wiki 页面，拼接输出到 stdout
- **为什么显式**：不能依赖 agent 读文件时"自然发生"，显式命令更安全、可脚本化
- **格式**：`--format md`（纯 markdown）或 `--format json`

#### memex lint
- **调用方**：agent / 周期 hook
- **作用**：扫描 wiki 状态，输出 JSON 报告
- **检查项**：孤儿页（无 inbound link）、断链（`[[xxx]]` 指向不存在的页）、frontmatter 缺失、`sources/` 长期未引用、候选无页概念（正文粗体提及但无 `[[link]]`）
- **修正**：CLI 只报问题，修正由 agent 读报告后执行

#### memex search
- **调用方**：agent
- **作用**：搜索 wiki 页面
- **引擎**：默认 ripgrep（零依赖）；`--engine qmd` 调系统 qmd（hybrid BM25+vector）；`--engine hybrid` 合并两者
- **qmd**：作为可选 peer dependency，不强制安装

#### memex new
- **调用方**：agent
- **作用**：按 schema 模板生成空 wiki 页面骨架（entity / concept / source / summary）
- **文件命名**：kebab-case

#### memex log
- **调用方**：agent
- **作用**：以规范格式追加到 `log.md`：`## [YYYY-MM-DD] <action> | <target> — <note>`
- **为什么不用 CLI**：保证格式一致性，避免 agent 写错

#### memex install-hooks
- **调用方**：用户（一次性）
- **作用**：把 SessionStart hook（`memex glob`）+ SessionEnd hook（`memex distill`）写入 `~/.claude/settings.json`

---

### 4.2 辅助命令

| 命令 | 调用方 | 作用 |
|------|--------|------|
| `memex status` | user | vault 概览：raw 待处理数 / wiki 页数 / orphan 数 / 最近 ingest |
| `memex link-check` | agent / user | 独立 `[[link]]` 校验，`--fix` 提示候选 |
| `memex index validate` | agent | 校验 `index.md` 是否覆盖所有 wiki 页面 |

---

## 5. 完整闭环数据流

```
[用户新开 Claude Code 会话]
        │
        ▼  SessionStart hook
  memex glob --project .   →   <project>/.llmwiki/local/wiki/  (相关页物化)
  项目 AGENTS.md @include  →   上下文注入
        │
        ▼  对话进行中
  [用户提出业务问题]
  [agent 搜索 wiki / 创建新页 / 更新现有页]
        │
        ▼  会话结束  SessionEnd hook
  memex distill ~/.claude/sessions/last-session.jsonl
        │
        ▼  raw/sessions/session-YYYY-MM-DD.md 生成
  用户/定时  memex ingest raw/sessions/session-YYYY-MM-DD.md
        │
        ▼  agent 读 AGENTS.md ingest schema
  更新 global/wiki/ 相关页面
  更新 index.md
  追加 log.md
  按需更新 <project>/AGENTS.md
        │
        ▼  定期
  memex lint --json   →   [报告]
  agent 消费报告，修正 wiki 问题
        │
        ▼  下次新会话，回到开头
```

---

## 6. 目录结构与 Schema

### 6.1 目录结构

```
~/.llmwiki/global/                    # global vault（CLI 主战场）
├── .llmwiki/config.json               # CLI 配置
├── raw/                               # immutable 源文件
│   ├── personal/
│   ├── research/
│   ├── reading/
│   ├── team/
│   └── sessions/session-*.md         # distill 产物
├── wiki/                              # agent 生成的 wiki
│   ├── <scene>/
│   │   ├── entities/                 # 实体（人物/公司/工具等）
│   │   ├── concepts/                # 概念
│   │   ├── sources/                 # 源文档
│   │   └── summaries/               # 合成（comparison/overview/synthesis）
├── AGENTS.md                          # 【核心】LLM Wiki Schema
├── index.md                           # wiki 目录（agent 更新）
└── log.md                             # append-only 时间线

<project>/.llmwiki/local/             # local vault（每项目一份）
├── wiki/                              # glob 投影的子集
└── AGENTS.md                          # 项目级 schema，含 @include
```

### 6.2 wiki 页面类型

| 类型 | 目录 | 说明 |
|------|------|------|
| entity | `entities/` | 实体：人物、公司、工具、项目 |
| concept | `concepts/` | 概念：方法论、设计模式、技术栈 |
| source | `sources/` | 源文档：文章、论文、网页、会话蒸馏 |
| summary | `summaries/` | 合成页，含 `subtype: comparison \| overview \| synthesis` |

### 6.3 @include 语法（local AGENTS.md）

```markdown
## @include ../global/wiki/frontend-engineering-management.md
## @include ./wiki/session-2026-04-15.md
## @include ./wiki/*.md
```

`memex inject` 解析这些行，读取文件并拼接输出。

---

## 7. MVP 验收标准

### 7.1 功能验收

- [ ] `memex init` 创建完整 global vault（raw/、wiki/、AGENTS.md、index.md、log.md）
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

### 7.2 鲁棒性验收

- [ ] 在 vault 外执行命令时 fallback 到 `~/.llmwiki/global`，不报错
- [ ] qmd 未安装时给出友好提示，不 panic
- [ ] `claude -p` 不存在时给出安装指引，不 panic

### 7.3 测试验收

- [ ] `src/core/` 模块 vitest 覆盖率 70%+
- [ ] `tests/fixtures/mock-vault/` 包含完整 mock vault

---

## 8. 技术约束

- **不调 LLM API**：CLI 永远不直接调用 Anthropic/OpenAI API，保持对所有 agent 的中立
- **不写 wiki 内容**：CLI 只做机械/校验，语义决策全交给 agent
- **不绑定特定 agent**：CLI 通过 shell 调用，Claude Code / Codex / Cursor / Windsurf 均可使用
- **MCP 延后**：Phase 2 再评估是否需要

---

## 9. Roadmap

### Phase 1 — MVP（本次实现）
所有核心命令 + 辅助命令

### Phase 2 — 增强
- `memex sync`：local vault 改动反向合并回 global
- `memex archive`：自动归档 stale 页面
- `memex compare`：对比两篇 source 对同一 entity 的叙述差异
- Cursor / Windsurf / Codex hook 模板

### Phase 3 — 生态
- `memex ui`：TUI/本地浏览器看 wiki 图谱
- MCP adapter（如生态需要）
- git merge 冲突 helper for markdown wiki

---

## 10. 成功指标

| 指标 | 目标 |
|------|------|
| wiki 页面年增长率 | MVP 后 3 个月达到 500+ 页 |
| agent ingest 自动化率 | watch 触发 ingest 占所有 ingest 的 60%+ |
| 上下文注入命中率 | glob 相关页包含当前会话涉及的所有 entity 80%+ |
| lint 问题修复率 | agent 读 lint 报告后，7 天内修复 80%+ 的报告问题 |
