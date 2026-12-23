---
name: graphify
description: Map and query KosKita's local code graph to find dependencies, callers, and architectural impact before reading many source files.
---

# Graphify for KosKita

From the repository root, check whether `graphify-out/graph.json` exists and belongs to the current checkout. If missing, stale after a pull/switch, or after code changes, rebuild:

```bash
uv tool install graphifyy==0.9.132
npm run graph:build
```

Install only if the CLI is missing or its version differs. The graph build is code-only with no LLM backend.

Use small, targeted queries:
- `graphify def NAME` to locate a definition.
- `graphify callers NAME` and `graphify callees NAME` to trace impact.
- `graphify query "QUESTION" --budget 2000` for a narrow subgraph.
- `graphify path "A" "B"` to trace dependencies.
- `graphify explain "NAME"` to inspect a symbol.
- Read `graphify-out/GRAPH_REPORT.md` for general architecture only when necessary.

Verify relevant source and tests before changing code. Graph results may be incomplete or inferred; they do not replace the repo's build/test requirements. If the CLI is unavailable, use normal targeted search. Never send private source to hosted services or enable semantic API extraction without the owner's approval. Do not commit generated output or install Git hooks automatically.

Upstream: https://github.com/Graphify-Labs/graphify
