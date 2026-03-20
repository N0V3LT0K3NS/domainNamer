# Free Sources

## Datamuse

- Primary online lexical expansion source
- Free and easy to call over HTTP
- Useful for:
  - `ml` means-like expansion
  - `rel_trg` trigger associations
  - `rel_syn` synonym lookup
  - `topics` topic biasing
  - `lc` left-context suggestions
  - `rc` right-context suggestions
  - `sp` spelling patterns
  - `sl` sound-like matching

## Urban Dictionary

- Optional slang drift layer only
- Good for internet register and vibe discovery
- Not an authority source
- Do not let it override structural validation

## Wordnik

- Optional diction adapter only
- Not required in v1
- Useful later for definitions, examples, and related-word enrichment when the operator explicitly wants it
- Do not make the skill depend on Wordnik credentials

## Porkbun

- Optional exact availability and pricing provider
- Free to self-setup if the operator has a Porkbun account and API keys
- Use:
  - `pricing/get`
  - `domain/checkDomain/{domain}`

## USPTO

- Default trademark sanity path is heuristic plus manual official search guidance
- TSDR API requires a key for some usage and is retrieval-oriented
- Do not present it as legal clearance
