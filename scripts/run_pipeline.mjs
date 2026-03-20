#!/usr/bin/env node

import { buildActiveTlds, loadTldSets, normalizeBool, parseArgs, writeOutput } from "./lib/core.mjs";
import { buildSemanticContext, generateWholeWordCandidates } from "./lib/semantics.mjs";
import { validateCandidates } from "./lib/validator.mjs";
import { applyPorkbunChecks, applyTldViability, applyTrademarkChecks } from "./lib/verifiers.mjs";

function confidenceRank(confidence) {
  if (confidence === "high") {
    return 3;
  }

  if (confidence === "medium") {
    return 2;
  }

  return 1;
}

function registryRank(status) {
  if (status === "Registry viability unverified") {
    return 3;
  }

  if (status === "doubtful") {
    return 2;
  }

  if (status === "restricted") {
    return 1;
  }

  return 0;
}

function availabilityRank(status) {
  if (status === "verified_available") {
    return 3;
  }

  if (status === "Exact registration availability unverified") {
    return 2;
  }

  if (status === "verified_unavailable") {
    return 1;
  }

  return 0;
}

function trademarkRank(status) {
  if (status === "clear_basic_check") {
    return 3;
  }

  if (status === "Trademark screening unverified") {
    return 2;
  }

  if (status === "possible_conflict") {
    return 1;
  }

  return 0;
}

const args = parseArgs();
const context = await buildSemanticContext(args);
const { allTlds, defaultEligible } = await loadTldSets();
const activeTlds = buildActiveTlds({
  allTlds,
  defaultEligible,
  suffixLengthPolicy: context.suffix_length_policy,
  useAllTlds: normalizeBool(args.use_all_tlds, false),
});

const generated = await generateWholeWordCandidates(context, activeTlds);
const { accepted, rejected } = await validateCandidates(generated, {
  activeTlds,
  compoundsAllowed: context.compounds_allowed,
});
const viability = await applyTldViability(accepted, { online: !context.offline });
const availability = await applyPorkbunChecks(viability);
const trademarked = await applyTrademarkChecks(availability);
const finalAccepted = trademarked
  .sort((left, right) => {
    const feasibilityDelta =
      registryRank(right.registry_viability) - registryRank(left.registry_viability) ||
      availabilityRank(right.exact_domain_availability) -
        availabilityRank(left.exact_domain_availability) ||
      trademarkRank(right.trademark_screening) - trademarkRank(left.trademark_screening) ||
      confidenceRank(right.confidence) - confidenceRank(left.confidence);

    if (feasibilityDelta !== 0) {
      return feasibilityDelta;
    }

    if ((right._score ?? 0) !== (left._score ?? 0)) {
      return (right._score ?? 0) - (left._score ?? 0);
    }

    return left.whole_word.localeCompare(right.whole_word);
  })
  .slice(0, context.count)
  .map(({ _score, semantic_hits, provenance, ...record }) => record);

const payload = {
  summary: {
    brief: context.brief,
    generated_candidates: generated.length,
    accepted_candidates: finalAccepted.length,
    rejected_candidates: rejected.length,
    active_tld_count: activeTlds.size,
    online_semantics: !context.offline,
    urban_enrichment: context.useUrban,
    porkbun_configured: Boolean(process.env.PORKBUN_API_KEY && process.env.PORKBUN_SECRET_API_KEY),
    uspto_api_configured: Boolean(process.env.USPTO_API_KEY),
  },
  accepted_candidates: finalAccepted,
};

if (args.diagnostics) {
  payload.rejected_candidates = rejected;
}

if (finalAccepted.length === 0) {
  payload.message = "No accepted candidates found under the current constraints.";
}

writeOutput(payload, args);
