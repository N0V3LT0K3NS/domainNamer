#!/usr/bin/env node

import { parseArgs, readJsonInput, writeOutput } from "./lib/core.mjs";
import { applyPorkbunChecks } from "./lib/verifiers.mjs";

const args = parseArgs();
const input = (await readJsonInput(args)) ?? {};
const records = input.accepted_candidates ?? input.candidates ?? [];
const checked = await applyPorkbunChecks(records);

writeOutput(
  {
    summary: {
      checked: checked.length,
      porkbun_configured: Boolean(process.env.PORKBUN_API_KEY && process.env.PORKBUN_SECRET_API_KEY),
    },
    accepted_candidates: checked,
  },
  args,
);
