---
name: "dot-closure-domains"
description: "Use when a user wants website domain ideas where stem.tld collapses into one intact whole word, and the work needs deterministic validation, semantic steering, or optional live checks for TLD viability, availability, price, or trademark risk."
---

# Dot-Closure Domains

Generate and verify domain candidates of the form `stem.tld` such that removing the dot yields exactly one whole word.

This skill is a constrained naming engine, not a free-form brainstorming skill. Treat the Dot-Closure Protocol as binding.

## Skill path

```bash
export CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
export DOTCLOSE_DIR="$CODEX_HOME/skills/dot-closure-domains"
```

## Default rules

- Use only `assets/default-eligible-tlds.txt` unless the operator explicitly widens suffix policy.
- Prefer ASCII only.
- Return 10 accepted candidates unless the user specifies a different count.
- Separate structural validity from live feasibility.
- Never claim availability unless a live exact-match check was performed.

## Quick start

Use the scripts directly with Node:

```bash
node "$DOTCLOSE_DIR/scripts/run_pipeline.mjs" \
  --brief "private collective base-model voting loom" \
  --meaning collective,signal,loom \
  --vibe uncanny,ritual,elegant \
  --register internet \
  --era near-future
```

Recommended command shapes:

```bash
# Normalize the brief into semantic axes
node "$DOTCLOSE_DIR/scripts/generate_candidates.mjs" --mode=steer --brief "..."

# Expand meaning, vibe, register, and era terms
node "$DOTCLOSE_DIR/scripts/generate_candidates.mjs" --mode=expand --brief "..." --meaning signal,loom

# Build a whole-word pool before validation
node "$DOTCLOSE_DIR/scripts/generate_candidates.mjs" --mode=synth --brief "..." --count 150

# Run the hard dot-closure validator
node "$DOTCLOSE_DIR/scripts/validate_dot_closure.mjs" --input candidates.json

# Check exact availability and price through Porkbun if keys exist
node "$DOTCLOSE_DIR/scripts/check_domain_porkbun.mjs" --input accepted.json

# Run basic trademark sanity heuristics
node "$DOTCLOSE_DIR/scripts/check_trademark_basic.mjs" --input accepted.json

# Full end-to-end pipeline
node "$DOTCLOSE_DIR/scripts/run_pipeline.mjs" --brief "..." --json
```

## Required workflow

1. Load TLD authority sets from local assets.
2. Determine the active suffix set from the current suffix policy.
3. Generate whole words first from the semantic brief.
4. Test suffix endings deterministically.
5. Reconstruct `stem + tld` exactly.
6. Hard-reject failures before ranking.
7. Score only survivors.
8. Run optional live checks in a separate pass.
9. Return only accepted candidates unless diagnostics were requested.

## Steering inputs

The pipeline accepts:

- `brief`
- `meaning`
- `vibe`
- `register`
- `era`
- `energy`
- `trend`
- `taboo`
- `real_word_only`
- `compounds_allowed`
- `suffix_length_policy`
- `count`
- `max_length`
- `offline`
- `use_urban`
- `use_all_tlds`

Example prompts to mirror:

- “Use $dot-closure-domains to generate eerie, elegant AI naming candidates for a collective loom product.”
- `meaning=collective,signal,loom`
- `vibe=uncanny,ritual,elegant`
- `register=internet`
- `era=near-future`

## Output contract

The pipeline returns accepted candidates with:

- `whole_word`
- `domain`
- `stem`
- `tld`
- `tld_validity`
- `lexical_type`
- `why_it_works`
- `hard_validation`
- `suffix_eligibility`
- `registry_viability`
- `exact_domain_availability`
- `trademark_screening`
- `risks_or_unknowns`
- `confidence`

YAML is the default human-facing output. Use `--json` for machine chaining.

## Truth language

Use these phrases exactly:

- `TLD valid`
- `Suffix eligible`
- `Registry viability unverified`
- `Exact registration availability unverified`
- `Trademark screening unverified`

Never say a domain is available without a live exact-match check.

## Live checks

- `Datamuse` is the default online semantic source and is free.
- `Urban Dictionary` is optional slang enrichment only. Do not treat it as authority.
- `Wordnik` is an optional adapter for later enrichment, but it is not required in v1.
- `Porkbun` is the optional exact-match availability and pricing provider.
- `USPTO` basic screening is heuristic by default. TSDR is retrieval-oriented, not full-text trademark search.

Environment variables:

```bash
export PORKBUN_API_KEY="..."
export PORKBUN_SECRET_API_KEY="..."
export USPTO_API_KEY="..."
```

If Porkbun credentials are absent, the skill must leave availability and price unverified.

## References

Open only what you need:

- Protocol: `references/protocol.md`
- Source priority and authority order: `references/source-priority.md`
- Steering semantics: `references/steering-axes.md`
- TLD risk rules: `references/tld-risk-rules.md`
- Live check truth language: `references/live-checks.md`
- Free source notes: `references/free-sources.md`

## Guardrails

- Reject aggressively.
- Do not invent TLDs.
- Do not smooth over structural failures.
- Do not treat branded or registry-limited suffixes as clean wins.
- Do not let slang lookup override deterministic validation.
- Do not treat price lookup as availability.
- Do not treat TSDR access as trademark clearance.
