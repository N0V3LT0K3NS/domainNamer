#!/usr/bin/env node

import {
  asArray,
  clamp,
  dedupeCandidates,
  fetchJson,
  loadTaxonomies,
  normalizeBool,
  tokenize,
  toNumber,
  uniq,
} from "./core.mjs";

const ENERGY_MAP = {
  soft: ["soft", "quiet", "tender", "velvet", "gentle", "lucid"],
  sharp: ["sharp", "sever", "exact", "keen", "crisp", "signal"],
  sterile: ["sterile", "clean", "white", "lucid", "clinical", "clear"],
  feral: ["feral", "wild", "untamed", "fang", "ghost", "raw"],
  ceremonial: ["ceremonial", "ritual", "choral", "oracle", "sacral", "solemn"],
};

const TREND_MAP = {
  rising: ["rising", "viral", "signal", "future", "novel", "fresh"],
  timeless: ["timeless", "classic", "noble", "ritual", "signal", "spiral"],
  "anti-trend": ["obscure", "quiet", "private", "strange", "ritual", "subtle"],
};

const TABOO_MAP = {
  clean: ["clean", "safe", "clear", "lucid", "polished"],
  edgy: ["edgy", "weird", "uncanny", "sharp", "glitch"],
  transgressive: ["transgressive", "occult", "feral", "forbidden", "haunted"],
};

const BRANDABLE_TLD_ENDINGS = new Set([
  "ai",
  "al",
  "am",
  "ar",
  "art",
  "as",
  "at",
  "bio",
  "cat",
  "eco",
  "fit",
  "fun",
  "icu",
  "ing",
  "ink",
  "ist",
  "law",
  "med",
  "men",
  "mom",
  "new",
  "now",
  "one",
  "pet",
  "pro",
  "pub",
  "red",
  "run",
  "sky",
  "spa",
  "tax",
  "top",
  "vet",
  "vin",
  "vip",
  "win",
  "zip",
]);

function getMapValues(map, keys) {
  return keys.flatMap((key) => map[key] ?? []);
}

function normalizeAxis(values) {
  return uniq(values.flatMap((value) => tokenize(value)));
}

export async function buildSemanticContext(args = {}) {
  const taxonomies = await loadTaxonomies();

  const brief = String(args.brief ?? args._?.join(" ") ?? "").trim();
  const meaning = normalizeAxis(asArray(args.meaning));
  const vibe = normalizeAxis(asArray(args.vibe));
  const register = normalizeAxis(asArray(args.register));
  const era = normalizeAxis(asArray(args.era));
  const energy = normalizeAxis(asArray(args.energy));
  const trend = normalizeAxis(asArray(args.trend));
  const taboo = normalizeAxis(asArray(args.taboo));
  const offline = normalizeBool(args.offline, false);
  const useUrban = normalizeBool(args.use_urban, false);
  const realWordOnly = normalizeBool(args.real_word_only, false);
  const compoundsAllowed = normalizeBool(args.compounds_allowed, false);

  const localExpansion = uniq([
    ...tokenize(brief),
    ...meaning,
    ...vibe,
    ...register,
    ...era,
    ...energy,
    ...trend,
    ...taboo,
    ...getMapValues(taxonomies.vibe, vibe),
    ...getMapValues(taxonomies.register, register),
    ...getMapValues(taxonomies.era, era),
    ...getMapValues(ENERGY_MAP, energy),
    ...getMapValues(TREND_MAP, trend),
    ...getMapValues(TABOO_MAP, taboo),
  ]);

  return {
    brief,
    meaning,
    vibe,
    register,
    era,
    energy,
    trend,
    taboo,
    offline,
    useUrban,
    real_word_only: realWordOnly,
    compounds_allowed: compoundsAllowed,
    count: clamp(toNumber(args.count, 10), 1, 250),
    max_length: clamp(toNumber(args.max_length, 14), 4, 32),
    suffix_length_policy: String(args.suffix_length_policy ?? "both").toLowerCase(),
    local_expansion: localExpansion,
  };
}

function buildSemanticHits(candidate, context) {
  const hits = new Set();

  for (const seed of context.local_expansion) {
    if (candidate.includes(seed) || seed.includes(candidate)) {
      hits.add(seed);
    }
  }

  return [...hits];
}

async function queryDatamuse(url) {
  const payload = await fetchJson(url);
  return Array.isArray(payload) ? payload : [];
}

export async function fetchDatamuseExpansion(context) {
  if (context.offline) {
    return [];
  }

  const seeds = uniq([
    ...context.meaning,
    ...context.vibe.slice(0, 2),
    ...context.register.slice(0, 1),
    ...tokenize(context.brief).slice(0, 3),
  ]).slice(0, 6);

  const results = [];

  for (const seed of seeds) {
    const topicSeed = context.meaning[0] ?? tokenize(context.brief)[0] ?? seed;
    const prefix = seed.slice(0, Math.min(seed.length, 3));
    const endpoints = [
      `https://api.datamuse.com/words?ml=${encodeURIComponent(seed)}&max=12`,
      `https://api.datamuse.com/words?rel_trg=${encodeURIComponent(seed)}&max=8`,
      `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(seed)}&max=8`,
      `https://api.datamuse.com/words?topics=${encodeURIComponent(topicSeed)}&max=8`,
      `https://api.datamuse.com/words?lc=${encodeURIComponent(seed)}&max=6`,
      `https://api.datamuse.com/words?rc=${encodeURIComponent(seed)}&max=6`,
      `https://api.datamuse.com/words?sp=${encodeURIComponent(`${prefix}*`)}&max=8`,
      `https://api.datamuse.com/words?sl=${encodeURIComponent(seed)}&max=6`,
    ];

    for (const endpoint of endpoints) {
      try {
        const entries = await queryDatamuse(endpoint);
        for (const entry of entries) {
          if (typeof entry.word !== "string") {
            continue;
          }

          results.push({
            whole_word: entry.word.toLowerCase(),
            lexical_type: "dictionary",
            provenance: [`datamuse:${seed}`],
          });
        }
      } catch {
        // Degrade quietly to local-only generation.
      }
    }
  }

  return results;
}

export async function fetchUrbanExpansion(context) {
  if (context.offline || !context.useUrban) {
    return [];
  }

  const seeds = uniq([...context.meaning, ...context.vibe, ...tokenize(context.brief)]).slice(0, 4);
  const results = [];

  for (const seed of seeds) {
    try {
      const payload = await fetchJson(
        `https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(seed)}`,
      );

      if (!Array.isArray(payload.list)) {
        continue;
      }

      for (const entry of payload.list.slice(0, 8)) {
        if (typeof entry.word === "string") {
          results.push({
            whole_word: entry.word.toLowerCase(),
            lexical_type: "ambiguous",
            provenance: [`urban:${seed}`],
          });
        }
      }
    } catch {
      // This source is optional and should never fail the pipeline.
    }
  }

  return results;
}

function stripCommonSuffixes(word) {
  return uniq([
    word,
    word.replace(/(ing|tion|sion|ment|ness|less|ship|ality|ality|ality|ive|ous|ical|ally|edly|edly|ed|ly|al|ar)$/i, ""),
    word.slice(0, Math.min(word.length, 6)),
    word.slice(0, Math.min(word.length, 5)),
  ]).filter((item) => item.length >= 3);
}

function looksPronounceable(word) {
  if (!/^[a-z]+$/.test(word)) {
    return false;
  }

  if (!/[aeiouy]/.test(word)) {
    return false;
  }

  if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(word)) {
    return false;
  }

  return true;
}

export function synthesizeLocalCandidates(context, activeTlds) {
  const rawWords = uniq(context.local_expansion.filter((word) => /^[a-z]+$/.test(word)));
  const roots = uniq(rawWords.flatMap(stripCommonSuffixes)).filter((root) => root.length >= 3);
  const usableEndings = [...activeTlds].filter((tld) => BRANDABLE_TLD_ENDINGS.has(tld));
  const candidates = [];

  for (const word of rawWords) {
    if (word.length >= 4 && word.length <= context.max_length) {
      candidates.push({
        whole_word: word,
        lexical_type: "dictionary",
        provenance: ["local:seed"],
      });
    }
  }

  if (context.real_word_only) {
    return candidates;
  }

  for (const root of roots) {
    for (const ending of usableEndings) {
      const wholeWord = `${root}${ending}`;

      if (wholeWord.length > context.max_length || wholeWord.length < 4) {
        continue;
      }

      if (!looksPronounceable(wholeWord)) {
        continue;
      }

      candidates.push({
        whole_word: wholeWord,
        lexical_type: "coined",
        provenance: [`synth:${root}+${ending}`],
      });
    }
  }

  return candidates;
}

export async function generateWholeWordCandidates(context, activeTlds) {
  const [datamuse, urban] = await Promise.all([
    fetchDatamuseExpansion(context),
    fetchUrbanExpansion(context),
  ]);

  const local = synthesizeLocalCandidates(context, activeTlds);
  const merged = dedupeCandidates([...local, ...datamuse, ...urban])
    .map((candidate) => ({
      ...candidate,
      semantic_hits: buildSemanticHits(candidate.whole_word, context),
    }))
    .filter((candidate) => candidate.whole_word.length <= context.max_length)
    .sort((left, right) => {
      const leftScore = (left.semantic_hits?.length ?? 0) + (left.lexical_type === "dictionary" ? 2 : 0);
      const rightScore = (right.semantic_hits?.length ?? 0) + (right.lexical_type === "dictionary" ? 2 : 0);

      if (leftScore !== rightScore) {
        return rightScore - leftScore;
      }

      return left.whole_word.localeCompare(right.whole_word);
    });

  return merged.slice(0, Math.max(context.count * 20, 80));
}
