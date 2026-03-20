#!/usr/bin/env node

import { buildActiveTlds, loadTldSets, normalizeBool, parseArgs, writeOutput } from "./lib/core.mjs";
import { buildSemanticContext, fetchDatamuseExpansion, fetchUrbanExpansion, generateWholeWordCandidates } from "./lib/semantics.mjs";

const args = parseArgs();
const mode = String(args.mode ?? "synth").toLowerCase();
const context = await buildSemanticContext(args);
const { allTlds, defaultEligible } = await loadTldSets();
const activeTlds = buildActiveTlds({
  allTlds,
  defaultEligible,
  suffixLengthPolicy: context.suffix_length_policy,
  useAllTlds: normalizeBool(args.use_all_tlds, false),
});

if (mode === "steer") {
  writeOutput(
    {
      summary: {
        brief: context.brief,
        offline: context.offline,
        use_urban: context.useUrban,
        real_word_only: context.real_word_only,
        compounds_allowed: context.compounds_allowed,
        suffix_length_policy: context.suffix_length_policy,
        active_tld_count: activeTlds.size,
      },
      semantic_axes: {
        meaning: context.meaning,
        vibe: context.vibe,
        register: context.register,
        era: context.era,
        energy: context.energy,
        trend: context.trend,
        taboo: context.taboo,
      },
      local_expansion: context.local_expansion,
    },
    args,
  );
  process.exit(0);
}

if (mode === "expand") {
  const [datamuse, urban] = await Promise.all([
    fetchDatamuseExpansion(context),
    fetchUrbanExpansion(context),
  ]);

  writeOutput(
    {
      summary: {
        brief: context.brief,
        offline: context.offline,
        active_tld_count: activeTlds.size,
      },
      local_expansion: context.local_expansion,
      datamuse: datamuse.slice(0, context.count * 4),
      urban: urban.slice(0, context.count * 2),
    },
    args,
  );
  process.exit(0);
}

const candidates = await generateWholeWordCandidates(context, activeTlds);

writeOutput(
  {
    summary: {
      brief: context.brief,
      generated: candidates.length,
      offline: context.offline,
      real_word_only: context.real_word_only,
    },
    candidates,
  },
  args,
);
