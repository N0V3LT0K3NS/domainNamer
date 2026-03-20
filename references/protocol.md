# Dot-Closure Protocol

The protocol is strict:

- A candidate must be `stem.tld`.
- Removing the dot must yield exactly one whole word.
- The suffix must exist in the embedded TLD corpus.
- By default the suffix must also exist in `default-eligible-tlds.txt`.
- `stem + tld` must reproduce the whole word exactly.
- No silent edits, implied letters, spacing tricks, or punctuation cheats.

Operational consequences:

- Generate whole words first.
- Test suffix endings deterministically.
- Reject failures before ranking.
- Return only accepted candidates unless diagnostics are explicitly requested.
