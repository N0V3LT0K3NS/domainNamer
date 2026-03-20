#!/usr/bin/env node

import { normalizeBool, parseArgs, readJsonInput, writeOutput } from "./lib/core.mjs";
import { applyTldViability } from "./lib/verifiers.mjs";

const args = parseArgs();
const input = (await readJsonInput(args)) ?? {};
const records = input.accepted_candidates ?? input.candidates ?? [];
const checked = await applyTldViability(records, { online: normalizeBool(args.online, true) });

writeOutput(
  {
    summary: {
      checked: checked.length,
      online: normalizeBool(args.online, true),
    },
    accepted_candidates: checked,
  },
  args,
);
