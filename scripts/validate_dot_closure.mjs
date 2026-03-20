#!/usr/bin/env node

import {
  buildActiveTlds,
  loadTldSets,
  normalizeBool,
  parseArgs,
  readJsonInput,
  writeOutput,
} from "./lib/core.mjs";
import { validateCandidates } from "./lib/validator.mjs";

const args = parseArgs();
const input = (await readJsonInput(args)) ?? {};
const candidates = input.candidates ?? input.accepted_candidates ?? [];
const { allTlds, defaultEligible } = await loadTldSets();
const activeTlds = buildActiveTlds({
  allTlds,
  defaultEligible,
  suffixLengthPolicy: args.suffix_length_policy ?? "both",
  useAllTlds: normalizeBool(args.use_all_tlds, false),
});

const { accepted, rejected } = await validateCandidates(candidates, {
  activeTlds,
  compoundsAllowed: normalizeBool(args.compounds_allowed, false),
});

const payload = {
  summary: {
    submitted: candidates.length,
    accepted: accepted.length,
    rejected: rejected.length,
    active_tld_count: activeTlds.size,
  },
  accepted_candidates: accepted,
};

if (args.diagnostics) {
  payload.rejected_candidates = rejected;
}

writeOutput(payload, args);
