#!/usr/bin/env node

import { FAMOUS_MARKS, fetchJson, levenshtein, sleep } from "./core.mjs";

const BRANDED_TLDS = new Set([
  "aaa",
  "abb",
  "abc",
  "aeg",
  "afl",
  "aig",
  "aol",
  "aws",
  "axa",
  "bbc",
  "bbt",
  "bcg",
  "bms",
  "bmw",
  "dhl",
  "fox",
  "gmx",
  "hbo",
  "ibm",
  "jcb",
  "jio",
  "jll",
  "jnj",
  "kia",
  "kpn",
  "mlb",
  "mls",
  "nba",
  "nec",
  "nfl",
  "nhk",
  "ntt",
  "obi",
  "ovh",
  "pnc",
  "pru",
  "pwc",
  "rwe",
  "sap",
  "sbi",
  "sbs",
  "scb",
  "sfr",
  "sky",
  "stc",
  "tdk",
  "tjx",
  "tui",
  "ubs",
  "uol",
  "ups",
  "vig",
  "wme",
  "wtc",
  "xin",
  "zip",
]);

const RESTRICTED_TLDS = new Set(["edu", "gov", "mil", "int"]);
const GEOGRAPHIC_TLDS = new Set(["bcn", "eus", "nyc", "rio", "nrw"]);
const OPEN_CCTLDS = new Set(["ai", "cc", "fm", "io", "me", "sh", "tv", "ws"]);

function downgradeConfidence(confidence) {
  if (confidence === "high") {
    return "medium";
  }

  return "low";
}

export async function applyTldViability(records, options = {}) {
  let bootstrapTlds = null;

  if (options.online) {
    try {
      const bootstrap = await fetchJson("https://data.iana.org/rdap/dns.json");
      bootstrapTlds = new Set(
        Array.isArray(bootstrap.services)
          ? bootstrap.services.flatMap((entry) => (Array.isArray(entry?.[0]) ? entry[0] : []))
          : [],
      );
    } catch {
      bootstrapTlds = null;
    }
  }

  return records.map((record) => {
    const next = { ...record, risks_or_unknowns: [...record.risks_or_unknowns] };

    if (BRANDED_TLDS.has(record.tld) || RESTRICTED_TLDS.has(record.tld)) {
      next.registry_viability = "restricted";
      next.risks_or_unknowns.push("TLD appears branded, sponsored, or policy-limited.");
      next.confidence = downgradeConfidence(next.confidence);
      return next;
    }

    if (GEOGRAPHIC_TLDS.has(record.tld)) {
      next.registry_viability = "doubtful";
      next.risks_or_unknowns.push("TLD appears geographic or locally scoped.");
      next.confidence = downgradeConfidence(next.confidence);
      return next;
    }

    if (record.tld.length === 2 && !OPEN_CCTLDS.has(record.tld)) {
      next.registry_viability = "doubtful";
      next.risks_or_unknowns.push("Two-letter TLD may have registry-specific retail restrictions.");
      next.confidence = downgradeConfidence(next.confidence);
      return next;
    }

    if (bootstrapTlds && !bootstrapTlds.has(record.tld)) {
      next.risks_or_unknowns.push("RDAP bootstrap did not clearly confirm this TLD.");
    }

    next.registry_viability = "Registry viability unverified";
    return next;
  });
}

function porkbunCredentialsPresent() {
  return Boolean(process.env.PORKBUN_API_KEY && process.env.PORKBUN_SECRET_API_KEY);
}

async function postPorkbun(endpoint) {
  return fetchJson(`https://api.porkbun.com/api/json/v3/${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      apikey: process.env.PORKBUN_API_KEY,
      secretapikey: process.env.PORKBUN_SECRET_API_KEY,
    }),
  });
}

export async function applyPorkbunChecks(records) {
  if (!porkbunCredentialsPresent()) {
    return records.map((record) => ({
      ...record,
      exact_domain_availability: "Exact registration availability unverified",
    }));
  }

  let pricing = {};

  try {
    const pricingPayload = await postPorkbun("pricing/get");
    pricing = pricingPayload.pricing ?? {};
  } catch {
    pricing = {};
  }

  const nextRecords = [];

  for (const record of records) {
    const next = { ...record, risks_or_unknowns: [...record.risks_or_unknowns] };

    try {
      const payload = await postPorkbun(`domain/checkDomain/${record.domain}`);
      const response = payload.response ?? {};

      if (String(response.avail).toLowerCase() === "yes") {
        next.exact_domain_availability = "verified_available";
      } else if (String(response.avail).toLowerCase() === "no") {
        next.exact_domain_availability = "verified_unavailable";
      } else {
        next.exact_domain_availability = "Exact registration availability unverified";
      }

      const tldPricing = pricing[record.tld];
      const promoPrice = response.price ?? tldPricing?.registration;
      const regularPrice = response.regularPrice ?? tldPricing?.registration;

      if (promoPrice) {
        next.risks_or_unknowns.push(
          regularPrice && regularPrice !== promoPrice
            ? `Porkbun price: $${promoPrice} promo, $${regularPrice} regular.`
            : `Porkbun price: $${promoPrice}.`,
        );
      }

      if (String(response.premium).toLowerCase() === "yes") {
        next.risks_or_unknowns.push("Domain is marked premium by Porkbun.");
        next.confidence = downgradeConfidence(next.confidence);
      }
    } catch {
      next.exact_domain_availability = "Exact registration availability unverified";
      next.risks_or_unknowns.push("Porkbun lookup failed or was incomplete.");
    }

    nextRecords.push(next);
    await sleep(150);
  }

  return nextRecords;
}

function trademarkHeuristic(word) {
  const normalized = word.toLowerCase();

  for (const mark of FAMOUS_MARKS) {
    if (normalized === mark) {
      return "exact";
    }

    if (normalized.includes(mark) || mark.includes(normalized)) {
      return "contains";
    }

    if (levenshtein(normalized, mark) <= 1) {
      return "near";
    }
  }

  return null;
}

async function tsdrReachable() {
  if (!process.env.USPTO_API_KEY) {
    return false;
  }

  try {
    await fetchJson("https://tsdrapi.uspto.gov/last-update/info.json", {
      headers: {
        "X-API-KEY": process.env.USPTO_API_KEY,
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function applyTrademarkChecks(records) {
  const apiReachable = await tsdrReachable();

  return records.map((record) => {
    const next = { ...record, risks_or_unknowns: [...record.risks_or_unknowns] };
    const heuristic = trademarkHeuristic(record.whole_word);

    if (heuristic) {
      next.trademark_screening = "possible_conflict";
      next.risks_or_unknowns.push("Basic screening suggests an obvious famous-mark collision.");
      next.confidence = "low";
      return next;
    }

    next.trademark_screening = "Trademark screening unverified";
    next.risks_or_unknowns.push(
      apiReachable
        ? "USPTO API is reachable, but automated full-text clearance is not performed in this skill."
        : "Run a manual USPTO TMsearch review before treating this as low risk.",
    );
    return next;
  });
}
