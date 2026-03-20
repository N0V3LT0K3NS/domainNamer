#!/usr/bin/env node

import {
  COMMON_COMPOUND_PARTS,
  isAsciiLetters,
  isLegalDnsLabel,
  loadBannedPatterns,
  uniq,
} from "./core.mjs";

function seamScore(stem, tld) {
  let score = 55;

  if (stem.length >= 3) {
    score += 8;
  }

  if (/[aeiouy]$/.test(stem) && /^[aeiouy]/.test(tld)) {
    score -= 8;
  }

  if (/[bcdfghjklmnpqrstvwxyz]{3,}$/.test(stem)) {
    score -= 10;
  }

  if (/^[bcdfghjklmnpqrstvwxyz]{2,}/.test(tld)) {
    score -= 8;
  }

  if (tld.length === 2) {
    score += 4;
  }

  return score;
}

function pronounceabilityScore(word) {
  let score = 50;

  if (/[aeiouy]/.test(word)) {
    score += 15;
  }

  if (!/[bcdfghjklmnpqrstvwxyz]{5,}/.test(word)) {
    score += 15;
  }

  if (word.length >= 5 && word.length <= 10) {
    score += 10;
  }

  return score;
}

function brandabilityScore(word, lexicalType) {
  let score = 48;

  if (lexicalType === "dictionary") {
    score += 10;
  } else if (lexicalType === "coined") {
    score += 6;
  }

  if (word.length >= 5 && word.length <= 9) {
    score += 12;
  }

  if (/^[a-z]+$/.test(word)) {
    score += 8;
  }

  return score;
}

function memorabilityScore(word) {
  let score = 40;

  if (word.length <= 8) {
    score += 18;
  } else if (word.length <= 11) {
    score += 10;
  }

  if (/(.)\1\1/.test(word)) {
    score -= 6;
  }

  return score;
}

function semanticFitScore(candidate) {
  return 40 + Math.min((candidate.semantic_hits?.length ?? 0) * 12, 36);
}

function splitEleganceScore(stem, tld) {
  let score = 50;

  if (stem.length >= 3 && tld.length >= 2) {
    score += 12;
  }

  if (stem.endsWith(tld[0] ?? "")) {
    score -= 6;
  }

  if (COMMON_COMPOUND_PARTS.has(tld)) {
    score -= 4;
  }

  return score;
}

function obviousCompound(word, stem, tld, compoundsAllowed) {
  if (compoundsAllowed) {
    return false;
  }

  if (COMMON_COMPOUND_PARTS.has(stem) || COMMON_COMPOUND_PARTS.has(tld)) {
    return true;
  }

  if (word.endsWith("shop") || word.endsWith("run") || word.endsWith("pay")) {
    return true;
  }

  return false;
}

function confidenceFromScore(score) {
  if (score >= 78) {
    return "high";
  }

  if (score >= 60) {
    return "medium";
  }

  return "low";
}

function buildWhyItWorks(candidate, split) {
  const hits = candidate.semantic_hits?.slice(0, 3) ?? [];
  const semanticNote = hits.length > 0 ? ` and stays aligned with ${hits.join(", ")}` : "";
  return `${candidate.whole_word} stays intact as ${split.stem}.${split.tld}${semanticNote}.`;
}

export async function validateCandidates(candidates, options) {
  const bannedPatterns = await loadBannedPatterns();
  const accepted = [];
  const rejected = [];

  for (const candidate of candidates) {
    const wholeWord = String(candidate.whole_word ?? candidate ?? "").toLowerCase();

    if (!wholeWord) {
      rejected.push({ whole_word: wholeWord, reason: "missing_whole_word" });
      continue;
    }

    if (!isAsciiLetters(wholeWord)) {
      rejected.push({ whole_word: wholeWord, reason: "non_ascii_or_non_alpha" });
      continue;
    }

    if (bannedPatterns.some((pattern) => pattern.test(wholeWord))) {
      rejected.push({ whole_word: wholeWord, reason: "banned_pattern" });
      continue;
    }

    const splits = uniq([...options.activeTlds])
      .filter((tld) => wholeWord.endsWith(tld) && wholeWord.length > tld.length)
      .map((tld) => {
        const stem = wholeWord.slice(0, -tld.length);
        return { stem, tld };
      })
      .filter((split) => isLegalDnsLabel(split.stem));

    if (splits.length === 0) {
      rejected.push({ whole_word: wholeWord, reason: "no_valid_suffix_split" });
      continue;
    }

    const viableSplits = splits.filter(
      (split) => !obviousCompound(wholeWord, split.stem, split.tld, options.compoundsAllowed),
    );

    if (viableSplits.length === 0) {
      rejected.push({ whole_word: wholeWord, reason: "compound_disallowed" });
      continue;
    }

    const scored = viableSplits
      .map((split) => {
        const score =
          seamScore(split.stem, split.tld) * 0.2 +
          pronounceabilityScore(wholeWord) * 0.15 +
          brandabilityScore(wholeWord, candidate.lexical_type ?? "ambiguous") * 0.2 +
          memorabilityScore(wholeWord) * 0.1 +
          semanticFitScore(candidate) * 0.15 +
          splitEleganceScore(split.stem, split.tld) * 0.1;

        return {
          split,
          score,
        };
      })
      .sort((left, right) => right.score - left.score);

    const best = scored[0];
    const record = {
      whole_word: wholeWord,
      domain: `${best.split.stem}.${best.split.tld}`,
      stem: best.split.stem,
      tld: best.split.tld,
      lexical_type: candidate.lexical_type ?? "ambiguous",
      why_it_works: buildWhyItWorks(candidate, best.split),
      tld_validity: "TLD valid",
      hard_validation: "pass",
      suffix_eligibility: "Suffix eligible",
      registry_viability: "Registry viability unverified",
      exact_domain_availability: "Exact registration availability unverified",
      trademark_screening: "Trademark screening unverified",
      risks_or_unknowns: [],
      confidence: confidenceFromScore(best.score),
      semantic_hits: candidate.semantic_hits ?? [],
      provenance: candidate.provenance ?? [],
      _score: Number(best.score.toFixed(2)),
    };

    accepted.push(record);
  }

  accepted.sort((left, right) => {
    if (left._score !== right._score) {
      return right._score - left._score;
    }

    return left.whole_word.localeCompare(right.whole_word);
  });

  return { accepted, rejected };
}
