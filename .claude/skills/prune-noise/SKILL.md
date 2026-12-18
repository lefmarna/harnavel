---
name: prune-noise
description: Audit and prune redundant or obsolete comments, docs, ADRs, and tests across the repository or a specified scope according to AGENTS.md and docs/testing-as-spec.md.
disable-model-invocation: true
argument-hint: "[scope or paths]"
---

# Prune Noise

Read `.agents/skills/prune-noise/SKILL.md` and follow it, resolving relative paths from that file's directory.
This file only registers the Claude frontmatter, which a symlink would lose; keep every instruction
in that file so the two copies cannot diverge.
