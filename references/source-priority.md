# Source Priority

Authority order for this skill:

1. Local TLD assets
   - `assets/default-eligible-tlds.txt`
   - `assets/all-tlds.txt`
2. Deterministic validator
3. Local risk heuristics
4. Optional IANA / RDAP fetches
5. Optional Porkbun availability and price checks
6. Optional USPTO-oriented trademark sanity checks

Rules:

- Local assets outrank memory.
- Structural validity outranks semantic cleverness.
- Availability and trademark status are separate from validity.
- If a live source is unavailable, degrade to explicit unverified labels.
