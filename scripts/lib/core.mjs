#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const SKILL_DIR = path.resolve(__dirname, "..", "..");
export const ASSET_DIR = path.join(SKILL_DIR, "assets");

export function parseArgs(argv = process.argv.slice(2)) {
  const parsed = { _: [] };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (!token.startsWith("--")) {
      parsed._.push(token);
      continue;
    }

    if (token.startsWith("--no-")) {
      parsed[token.slice(5).replaceAll("-", "_")] = false;
      continue;
    }

    const maybeEquals = token.indexOf("=");

    if (maybeEquals !== -1) {
      const key = token.slice(2, maybeEquals).replaceAll("-", "_");
      parsed[key] = token.slice(maybeEquals + 1);
      continue;
    }

    const key = token.slice(2).replaceAll("-", "_");
    const next = argv[index + 1];

    if (!next || next.startsWith("--")) {
      parsed[key] = true;
      continue;
    }

    parsed[key] = next;
    index += 1;
  }

  return parsed;
}

export function asArray(value) {
  if (Array.isArray(value)) {
    return value.flatMap((item) => asArray(item));
  }

  if (value === undefined || value === null || value === false) {
    return [];
  }

  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function uniq(values) {
  return [...new Set(values)];
}

export function tokenize(text) {
  return uniq(
    String(text ?? "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\x00-\x7F]/g, "")
      .split(/[^a-z0-9]+/g)
      .map((item) => item.trim())
      .filter(Boolean),
  );
}

export function isAsciiLetters(value) {
  return /^[a-z]+$/.test(value);
}

export function isLegalDnsLabel(value) {
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function toNumber(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export async function readAssetLines(name) {
  const raw = await readFile(path.join(ASSET_DIR, name), "utf8");

  return raw
    .split(/\r?\n/g)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line && !line.startsWith("#"));
}

export async function readAssetJson(name) {
  return JSON.parse(await readFile(path.join(ASSET_DIR, name), "utf8"));
}

export async function loadTldSets() {
  const [allTlds, defaultEligible] = await Promise.all([
    readAssetLines("all-tlds.txt"),
    readAssetLines("default-eligible-tlds.txt"),
  ]);

  return {
    allTlds: new Set(allTlds),
    defaultEligible: new Set(defaultEligible),
  };
}

export async function loadTaxonomies() {
  const [vibe, register, era] = await Promise.all([
    readAssetJson("vibe-taxonomy.json"),
    readAssetJson("register-taxonomy.json"),
    readAssetJson("era-taxonomy.json"),
  ]);

  return { vibe, register, era };
}

export async function loadBannedPatterns() {
  const lines = await readAssetLines("banned-patterns.txt");
  return lines.map((pattern) => new RegExp(pattern, "i"));
}

export async function readJsonInput(args) {
  if (args.input) {
    return JSON.parse(await readFile(path.resolve(String(args.input)), "utf8"));
  }

  if (process.stdin.isTTY) {
    return null;
  }

  const chunks = [];

  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : null;
}

function yamlScalar(value) {
  if (value === null || value === undefined) {
    return "null";
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  return JSON.stringify(String(value));
}

export function toYaml(value, indent = 0) {
  const prefix = " ".repeat(indent);

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return `${prefix}[]`;
    }

    return value
      .map((item) => {
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const nested = toYaml(item, indent + 2).slice(indent + 2);
          return `${prefix}- ${nested}`;
        }

        if (Array.isArray(item)) {
          return `${prefix}-\n${toYaml(item, indent + 2)}`;
        }

        return `${prefix}- ${yamlScalar(item)}`;
      })
      .join("\n");
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value);

    if (entries.length === 0) {
      return `${prefix}{}`;
    }

    return entries
      .map(([key, item]) => {
        if (Array.isArray(item)) {
          if (item.length === 0) {
            return `${prefix}${key}: []`;
          }

          return `${prefix}${key}:\n${toYaml(item, indent + 2)}`;
        }

        if (item && typeof item === "object") {
          return `${prefix}${key}:\n${toYaml(item, indent + 2)}`;
        }

        return `${prefix}${key}: ${yamlScalar(item)}`;
      })
      .join("\n");
  }

  return `${prefix}${yamlScalar(value)}`;
}

export function writeOutput(payload, args = {}) {
  const format = args.json || args.format === "json" ? "json" : "yaml";

  if (format === "json") {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return;
  }

  process.stdout.write(`${toYaml(payload)}\n`);
}

export function buildActiveTlds({
  defaultEligible,
  allTlds,
  suffixLengthPolicy = "both",
  useAllTlds = false,
}) {
  const source = useAllTlds ? allTlds : defaultEligible;
  const policy = String(suffixLengthPolicy ?? "both").toLowerCase();

  return new Set(
    [...source].filter((tld) => {
      if (!isAsciiLetters(tld)) {
        return false;
      }

      if (policy === "2") {
        return tld.length === 2;
      }

      if (policy === "3") {
        return tld.length === 3;
      }

      return tld.length === 2 || tld.length === 3;
    }),
  );
}

export function dedupeCandidates(candidates) {
  const seen = new Map();

  for (const candidate of candidates) {
    const wholeWord = String(candidate.whole_word ?? "").toLowerCase();

    if (!wholeWord) {
      continue;
    }

    if (!seen.has(wholeWord)) {
      seen.set(wholeWord, {
        ...candidate,
        whole_word: wholeWord,
        provenance: uniq(candidate.provenance ?? []),
        semantic_hits: uniq(candidate.semantic_hits ?? []),
      });
      continue;
    }

    const existing = seen.get(wholeWord);
    seen.set(wholeWord, {
      ...existing,
      provenance: uniq([...(existing.provenance ?? []), ...(candidate.provenance ?? [])]),
      semantic_hits: uniq([...(existing.semantic_hits ?? []), ...(candidate.semantic_hits ?? [])]),
      lexical_type:
        existing.lexical_type === "dictionary" || candidate.lexical_type === "dictionary"
          ? "dictionary"
          : existing.lexical_type === "coined" && candidate.lexical_type === "coined"
            ? "coined"
            : "ambiguous",
    });
  }

  return [...seen.values()];
}

export function normalizeBool(value, fallback = false) {
  if (value === undefined || value === null) {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).toLowerCase();
  return ["1", "true", "yes", "y", "on"].includes(normalized);
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error(`Request failed with ${response.status} for ${url}`);
  }

  return response.json();
}

export const COMMON_COMPOUND_PARTS = new Set([
  "ai",
  "app",
  "art",
  "bio",
  "cat",
  "dot",
  "fit",
  "fun",
  "law",
  "men",
  "mom",
  "pet",
  "pro",
  "pub",
  "red",
  "run",
  "sex",
  "ski",
  "sky",
  "spa",
  "tax",
  "top",
  "vet",
  "vip",
  "win",
  "zip"
]);

export const FAMOUS_MARKS = new Set([
  "amazon",
  "apple",
  "google",
  "meta",
  "microsoft",
  "netflix",
  "nike",
  "oracle",
  "openai",
  "samsung",
  "tesla",
  "uber"
]);

export function levenshtein(a, b) {
  const left = String(a);
  const right = String(b);
  const grid = Array.from({ length: left.length + 1 }, () =>
    Array.from({ length: right.length + 1 }, () => 0),
  );

  for (let row = 0; row <= left.length; row += 1) {
    grid[row][0] = row;
  }

  for (let column = 0; column <= right.length; column += 1) {
    grid[0][column] = column;
  }

  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      const cost = left[row - 1] === right[column - 1] ? 0 : 1;

      grid[row][column] = Math.min(
        grid[row - 1][column] + 1,
        grid[row][column - 1] + 1,
        grid[row - 1][column - 1] + cost,
      );
    }
  }

  return grid[left.length][right.length];
}
