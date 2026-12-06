/** Text extraction and free-text search over the registry and lineage. */

import { normalizeInput } from './input.mjs';
import { countryName } from './countries.mjs';

const COLON_OR_HYPHEN = /\b[0-9A-Fa-f]{2}(?:[:\-][0-9A-Fa-f]{2}){5}/g;
const CISCO = /\b[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}/g;
const SPACED = /\b[0-9A-Fa-f]{2}(?:\s+[0-9A-Fa-f]{2}){5}/g;
const BARE = /\b[0-9A-Fa-f]{12}\b/g;

/**
 * Extract full MAC addresses from arbitrary text (CLI output, tickets, logs).
 * Bare 12-hex tokens are accepted only with clean boundaries so UUID tails and
 * longer identifiers are not misread. Returns unique uppercase hex strings.
 */
export function extractMacs(text) {
  const source = String(text ?? '');
  const found = new Map();

  const accept = (value) => {
    const normalized = normalizeInput(value);
    if (normalized.ok && normalized.hex.length === 12) found.set(normalized.hex, true);
  };

  for (const match of source.matchAll(COLON_OR_HYPHEN)) accept(match[0]);
  for (const match of source.matchAll(CISCO)) accept(match[0]);
  for (const match of source.matchAll(SPACED)) accept(match[0]);

  for (const match of source.matchAll(BARE)) {
    const before = match.index > 0 ? source[match.index - 1] : '';
    if (before && /[0-9A-Fa-f:.\-]/.test(before)) continue; // e.g. a UUID tail
    accept(match[0]);
  }

  return [...found.keys()];
}

function normalizeOrg(name) {
  return String(name ?? '')
    .toUpperCase()
    .replace(/[.,'"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function reasonLabel(reason) {
  const labels = {
    vendor: 'Vendor',
    former: 'Former owner',
    country: 'Country',
    registry: 'Block type',
    prefix: 'Prefix',
    registered: 'Registration year',
  };
  return labels[reason.type] ?? reason.type;
}

/**
 * Free-text search across current organizations, former organizations from
 * lineage, countries, registry types, prefixes, and registration years.
 * All tokens must match; results are ranked and capped.
 */
export function searchRegistry(registry, lineage, query, { limit = 200 } = {}) {
  const tokens = String(query ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 6);
  if (tokens.length === 0) return { matches: [], total: 0, truncated: false, portfolio: null };

  const formerByPrefix = new Map();
  for (const entry of lineage?.all?.() ?? []) {
    formerByPrefix.set(
      entry.prefix,
      entry.events.map((event) => event.orgName).filter(Boolean),
    );
  }

  const matchToken = (record, formerNames, token) => {
    const org = normalizeOrg(record.orgName).toLowerCase();
    if (org === token) return { score: 100, reason: { type: 'vendor' } };
    if (org.split(' ').some((word) => word.startsWith(token))) {
      return { score: 80, reason: { type: 'vendor' } };
    }
    if (org.includes(token)) return { score: 60, reason: { type: 'vendor' } };

    const former = formerNames.find((name) => normalizeOrg(name).toLowerCase().includes(token));
    if (former) return { score: 70, reason: { type: 'former', detail: former } };

    const country = record.country ? String(record.country).toLowerCase() : '';
    const name = countryName(record.country)?.toLowerCase() ?? '';
    if (country && (name === token || country === token)) {
      return { score: 55, reason: { type: 'country', detail: record.country.toUpperCase() } };
    }
    if (name && name.split(' ').some((word) => word.startsWith(token))) {
      return { score: 48, reason: { type: 'country', detail: record.country.toUpperCase() } };
    }
    if (name.includes(token)) {
      return { score: 42, reason: { type: 'country', detail: record.country.toUpperCase() } };
    }

    if (record.blockType?.toLowerCase() === token) {
      return { score: 40, reason: { type: 'registry', detail: record.blockType } };
    }
    if (/^[0-9a-f]+$/.test(token) && record.prefix.toLowerCase().startsWith(token)) {
      return { score: 75, reason: { type: 'prefix' } };
    }
    if (record.firstSeen && record.firstSeen.startsWith(token)) {
      return { score: 45, reason: { type: 'registered', detail: record.firstSeen.slice(0, 4) } };
    }
    return null;
  };

  const matches = [];
  for (const record of registry.records()) {
    const formerNames = formerByPrefix.get(record.prefix) ?? [];
    let score = 0;
    let reason = null;
    let matchedAll = true;
    for (const token of tokens) {
      const hit = matchToken(record, formerNames, token);
      if (!hit) {
        matchedAll = false;
        break;
      }
      score += hit.score;
      if (!reason) reason = hit.reason;
    }
    if (matchedAll) matches.push({ record, score, reason });
  }

  // Typos: when the exact pass finds nothing, fall back to a deterministic
  // fuzzy match over vendor names (no library; 58k names stay fast).
  if (matches.length === 0) {
    for (const record of registry.records()) {
      const org = normalizeOrg(record.orgName).toLowerCase();
      if (!org) continue;
      let score = 0;
      let matchedAll = true;
      for (const token of tokens) {
        const hit = fuzzyMatchOrg(org, token);
        if (!hit) {
          matchedAll = false;
          break;
        }
        score += hit;
      }
      if (matchedAll) matches.push({ record, score, reason: { type: 'vendor' } });
    }
    matches.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.record.prefix < b.record.prefix ? -1 : 1;
    });
  }

  matches.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.record.prefix < b.record.prefix ? -1 : 1;
  });

  const total = matches.length;
  let portfolio = null;
  if (tokens.length === 1 && matches.length > 0) {
    const firstOrg = normalizeOrg(matches[0].record.orgName).toLowerCase();
    const sameVendor = matches.every(
      (match) => normalizeOrg(match.record.orgName).toLowerCase() === firstOrg,
    );
    if (sameVendor) {
      const stats = registry.portfolio(matches[0].record.orgName);
      if (stats) portfolio = { orgName: matches[0].record.orgName, ...stats };
    }
  }

  return { matches: matches.slice(0, limit), total, truncated: total > limit, portfolio };
}

/** Random unicast MAC: I/G bit clear, all other bits uniform. */
export function randomMac({ random = Math.random } = {}) {
  let hex = '';
  for (let index = 0; index < 6; index += 1) {
    const octet = Math.floor(random() * 256);
    // Clear the I/G (multicast) bit so the address is a unicast device
    // address; the U/L bit stays random, so results mix registered vendors
    // with locally administered (randomized) addresses.
    const value = index === 0 ? octet & 0b11111110 : octet;
    hex += value.toString(16).padStart(2, '0');
  }
  return hex.toUpperCase();
}

/**
 * Deterministic typo tolerance for one token against one org name.
 * Returns a score or 0 when the token is not a plausible fuzzy match.
 */
export function fuzzyMatchOrg(org, token) {
  for (const word of org.split(' ')) {
    if (word.startsWith(token)) return 60;
    if (token.startsWith(word) && word.length >= 3) return 50;
    if (nearSameLength(word, token)) return 40;
    if (word.includes(token)) return 35;
  }
  if (org.includes(token)) return 25;
  if (isSubsequence(org, token)) return 10;
  return 0;
}

/** Same length and ≤1 substitution at length 4, ≤2 for length 5+. */
function nearSameLength(word, token) {
  if (word.length !== token.length || word.length < 4) return false;
  const allowed = word.length === 4 ? 1 : 2;
  let differences = 0;
  for (let index = 0; index < word.length; index += 1) {
    if (word[index] !== token[index]) {
      differences += 1;
      if (differences > allowed) return false;
    }
  }
  return true;
}

function isSubsequence(haystack, needle) {
  let position = 0;
  for (const char of haystack) {
    if (char === needle[position]) position += 1;
    if (position === needle.length) return true;
  }
  return needle.length === 0;
}

/** Aggregate batch/extraction results into one compact summary. */
export function summarizeLookups(entries) {
  const summary = {
    total: entries.length,
    matched: 0,
    unregistered: 0,
    randomized: 0,
    hypervisor: 0,
    special: 0,
    specialAddress: 0,
    specialPurpose: 0,
    specialMac: 0,
    technology: 0,
    technologyMac: 0,
    technologyAddress: 0,
    wellKnown: 0,
    wellKnownMac: 0,
    wellKnownAddress: 0,
    reserved: 0,
    reservedMac: 0,
    reservedAddress: 0,
    nonRegistered: 0,
    nonRegisteredMac: 0,
    nonRegisteredAddress: 0,
    tech: 0,
    techMac: 0,
    nlb: 0,
    microsoftNlb: 0,
    msNlb: 0,
    invalid: 0,
    partial: 0,
    vendors: [],
  };
  const vendorCounts = new Map();

  for (const { result } of entries) {
    const specialValue =
      result.special ?? result.specialAddress ?? result.specialPurpose ?? result.specialMac ??
      result.technology ?? result.technologyMac ?? result.technologyAddress ??
      result.wellKnown ?? result.wellKnownMac ?? result.wellKnownAddress ??
      result.reserved ?? result.reservedMac ?? result.reservedAddress ??
      result.nonRegistered ?? result.nonRegisteredMac ?? result.nonRegisteredAddress ??
      result.tech ?? result.techMac ?? result.nlb ?? result.microsoftNlb ?? result.msNlb ?? null;
    if (result.kind === 'match') {
      summary.matched += 1;
      const name = result.match.orgName || 'Unknown organization';
      vendorCounts.set(name, (vendorCounts.get(name) ?? 0) + 1);
    } else if (result.kind === 'none') {
      if (!specialValue) summary.unregistered += 1;
    } else if (result.kind === 'partial') {
      summary.partial += 1;
    } else {
      summary.invalid += 1;
    }
    if (result.hypervisor) summary.hypervisor += 1;
    if (result.randomization?.likely) summary.randomized += 1;
    if (specialValue) {
      summary.special += 1;
      summary.specialAddress += 1;
      summary.specialPurpose += 1;
      summary.specialMac += 1;
      summary.technology += 1;
      summary.technologyMac += 1;
      summary.technologyAddress += 1;
      summary.wellKnown += 1;
      summary.wellKnownMac += 1;
      summary.wellKnownAddress += 1;
      summary.reserved += 1;
      summary.reservedMac += 1;
      summary.reservedAddress += 1;
      summary.nonRegistered += 1;
      summary.nonRegisteredMac += 1;
      summary.nonRegisteredAddress += 1;
      summary.tech += 1;
      summary.techMac += 1;
      if (specialValue.id === 'microsoft-nlb') {
        summary.nlb += 1;
        summary.microsoftNlb += 1;
        summary.msNlb += 1;
      }
    }
  }

  summary.vendors = [...vendorCounts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 3)
    .map(([name, count]) => ({ name, count }));

  return summary;
}

export { reasonLabel };
