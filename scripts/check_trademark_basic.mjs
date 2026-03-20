#!/usr/bin/env node

import { parseArgs, readJsonInput, writeOutput } from "./lib/core.mjs";
import { applyTrademarkChecks } from "./lib/verifiers.mjs";

const args = parseArgs();
const input = (await readJsonInput(args)) ?? {};
const records = input.accepted_candidates ?? input.candidates ?? [];
const checked = await applyTrademarkChecks(records);

writeOutput(
  {
    summary: {
      checked: checked.length,
      uspto_api_configured: Boolean(process.env.USPTO_API_KEY),
    },
    accepted_candidates: checked,
  },
  args,
);
