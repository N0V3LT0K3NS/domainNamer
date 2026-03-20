# TLD Risk Rules

TLD classes in this skill:

- `restricted`
  - obviously branded or single-registrant
  - obvious government / education / military / infrastructure suffixes
- `doubtful`
  - geographic or policy-sensitive suffixes
  - many ccTLDs with unclear retail access rules
- `Registry viability unverified`
  - structurally valid but not verified as ordinarily registerable

Examples that should be penalized or blocked:

- branded: `aws`, `ibm`, `nba`, `nfl`, `aeg`, `dhl`, `kia`, `sap`, `ups`
- sponsored or policy-limited: `gov`, `edu`, `mil`, `int`
- geographic: `bcn`, `eus`, `rio`, `nyc`, `nrw`

Do not confuse:

- suffix exists
- suffix is eligible
- suffix is probably usable
- exact domain is available

Those are separate claims.
