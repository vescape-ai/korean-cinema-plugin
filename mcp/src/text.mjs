const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeHtml(input) {
  if (!input) return "";
  return String(input).replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, code) => {
    if (code[0] === "#") {
      const num = code[1] === "x" || code[1] === "X"
        ? Number.parseInt(code.slice(2), 16)
        : Number.parseInt(code.slice(1), 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    return NAMED_ENTITIES[code] ?? match;
  });
}

export function normalizeText(input) {
  return decodeHtml(input || "")
    .replace(/[\s\p{P}\p{S}_]+/gu, "")
    .toLowerCase();
}

export function todayKst() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function normalizeDate(input) {
  if (!input) {
    const dash = todayKst();
    return { ymd: dash.replace(/-/g, ""), ymdDash: dash };
  }
  const clean = String(input).trim().replace(/-/g, "");
  if (!/^\d{8}$/.test(clean)) {
    throw new Error(`Invalid date "${input}". Expected YYYY-MM-DD or YYYYMMDD.`);
  }
  return {
    ymd: clean,
    ymdDash: `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`,
  };
}

export function formatTime(input) {
  if (!input) return undefined;
  const digits = String(input).trim().replace(":", "");
  if (!/^\d{3,4}$/.test(digits)) return String(input).trim();
  const padded = digits.length === 3 ? `0${digits}` : digits;
  return `${padded.slice(0, 2)}:${padded.slice(2, 4)}`;
}

export function timeToMinutes(input) {
  if (!input) return null;
  const digits = String(input).trim().replace(":", "");
  if (!/^\d{3,4}$/.test(digits)) return null;
  const padded = digits.length === 3 ? `0${digits}` : digits;
  const hh = Number.parseInt(padded.slice(0, 2), 10);
  const mm = Number.parseInt(padded.slice(2, 4), 10);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

export function parseIntOrUndefined(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const n = Number.parseInt(String(value), 10);
  return Number.isFinite(n) ? n : undefined;
}

export function parseFloatOrUndefined(value) {
  if (value === null || value === undefined || value === "") return undefined;
  const n = Number.parseFloat(String(value));
  return Number.isFinite(n) ? n : undefined;
}

export function compactObject(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null && v !== "") {
      out[k] = v;
    }
  }
  return out;
}
