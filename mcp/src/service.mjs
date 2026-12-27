import { fetchCgvShowtimes, fetchCgvTheaters } from "./chains/cgv.mjs";
import { fetchCinecubeShowtimes, getCinecubeTheaters } from "./chains/cinecube.mjs";
import { fetchLotteShowtimes, fetchLotteTheaters, normalizeLotteCinemaId } from "./chains/lotte.mjs";
import { fetchMegaboxShowtimes, fetchMegaboxTheaters } from "./chains/megabox.mjs";
import { createHttpClient } from "./http.mjs";
import { compactObject, normalizeDate, normalizeText, timeToMinutes } from "./text.mjs";

export const ALL_CHAINS = ["cgv", "megabox", "lotte", "cinecube"];

const CHAIN_ALIASES = {
  cgv: "cgv",
  씨지브이: "cgv",
  megabox: "megabox",
  메가박스: "megabox",
  lotte: "lotte",
  lottecinema: "lotte",
  롯데: "lotte",
  롯데시네마: "lotte",
  cinecube: "cinecube",
  씨네큐브: "cinecube",
};

const CHAIN_LABELS = {
  cgv: "CGV",
  megabox: "메가박스",
  lotte: "롯데시네마",
  cinecube: "씨네큐브",
};

const CACHE_TTL_MS = 30 * 60 * 1000;

export function normalizeChains(input) {
  if (!input) return [...ALL_CHAINS];
  const rawList = Array.isArray(input) ? input : String(input).split(",");
  const out = [];
  for (const raw of rawList) {
    const key = CHAIN_ALIASES[normalizeText(raw)];
    if (key && !out.includes(key)) out.push(key);
  }
  return out.length > 0 ? out : [...ALL_CHAINS];
}

export function matchesRegion(theaterRegion, queryRegion) {
  if (!queryRegion) return true;
  const qTokens = String(queryRegion)
    .split(/[\s,/·]+/)
    .map(normalizeText)
    .filter(Boolean);
  if (qTokens.length === 0) return true;
  const tNorm = normalizeText(theaterRegion);
  const tParts = String(theaterRegion || "")
    .split(/[\s,/·]+/)
    .map(normalizeText)
    .filter(Boolean);
  return qTokens.some(
    (q) => tNorm.includes(q) || tParts.some((p) => p.includes(q) || q.includes(p)),
  );
}

export function matchesTheaterQuery(theater, queries) {
  if (!queries || queries.length === 0) return true;
  const nameNorm = normalizeText(theater.theater_name);
  const chainNameNorm = normalizeText(`${theater.chain}${theater.theater_name}`);
  const chainOnlyNorm = normalizeText(theater.chain);
  const addrNorm = normalizeText(theater.address || "");

  return queries.some((raw) => {
    const q = normalizeText(raw);
    if (!q) return true;
    return (
      nameNorm.includes(q) ||
      chainNameNorm.includes(q) ||
      (addrNorm && addrNorm.includes(q)) ||
      (theater.chain_code === "cinecube" && (chainOnlyNorm.includes(q) || q.includes("씨네큐브") || q.includes("광화문")))
    );
  });
}

async function runWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = nextIdx;
      nextIdx += 1;
      if (idx >= items.length) break;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

export function createCinemaService({ http = createHttpClient(), cacheTtlMs = CACHE_TTL_MS } = {}) {
  const theaterCache = new Map();

  async function getChainTheaters(chainCode) {
    if (chainCode === "cinecube") {
      return getCinecubeTheaters();
    }
    const now = Date.now();
    const cached = theaterCache.get(chainCode);
    if (cached && now - cached.at < cacheTtlMs) {
      return cached.items;
    }
    let items;
    if (chainCode === "cgv") {
      items = await fetchCgvTheaters(http);
    } else if (chainCode === "megabox") {
      items = await fetchMegaboxTheaters(http);
    } else if (chainCode === "lotte") {
      items = await fetchLotteTheaters(http);
    } else {
      items = [];
    }
    theaterCache.set(chainCode, { at: now, items });
    return items;
  }

  async function listTheaters({ chain, chains, region, query } = {}) {
    const t0 = Date.now();
    const targetChains = normalizeChains(chains || chain);
    const warnings = [];
    const theaters = [];

    const settled = await Promise.all(
      targetChains.map(async (c) => {
        try {
          return { chain: c, items: await getChainTheaters(c) };
        } catch (err) {
          warnings.push(`${CHAIN_LABELS[c]} 극장 목록 조회 실패: ${err.message}`);
          return { chain: c, items: [] };
        }
      }),
    );

    const queryList = Array.isArray(query)
      ? query.map((s) => String(s).trim()).filter(Boolean)
      : query
        ? String(query)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

    for (const { items } of settled) {
      for (const th of items) {
        if (!matchesRegion(th.region, region)) continue;
        if (queryList.length > 0 && !matchesTheaterQuery(th, queryList)) continue;
        theaters.push(
          compactObject({
            chain: th.chain,
            chain_code: th.chain_code,
            theater_id: th.theater_id,
            theater_name: th.theater_name,
            region: th.region,
            address: th.address,
          }),
        );
      }
    }

    return {
      elapsed_ms: Date.now() - t0,
      count: theaters.length,
      theaters,
      warnings,
    };
  }

  function parseExplicitTheaterSpec(spec) {
    if (typeof spec === "string") {
      const trimmed = spec.trim();
      if (normalizeText(trimmed) === "cinecube" || trimmed === "씨네큐브") {
        return { chain_code: "cinecube", theater_id: "cinecube", theater_name: "광화문", region: "서울" };
      }
      const colonIdx = trimmed.indexOf(":");
      if (colonIdx > 0) {
        const chainCode = CHAIN_ALIASES[normalizeText(trimmed.slice(0, colonIdx))];
        const id = trimmed.slice(colonIdx + 1).trim();
        if (chainCode && id) {
          return {
            chain_code: chainCode,
            theater_id: chainCode === "lotte" ? normalizeLotteCinemaId(id) : id,
            theater_name: id,
          };
        }
      }
      throw new Error(`Invalid theater_ids item "${spec}". Use "cgv:0074", "megabox:1351", "lotte:1|0001|1016", or "cinecube".`);
    }
    if (spec && typeof spec === "object") {
      const chainCode = CHAIN_ALIASES[normalizeText(spec.chain || spec.chain_code)];
      const id = String(spec.theater_id || (chainCode === "cinecube" ? "cinecube" : "")).trim();
      if (!chainCode || !id) {
        throw new Error(`Invalid theater_ids object: ${JSON.stringify(spec)}`);
      }
      return {
        chain_code: chainCode,
        theater_id: chainCode === "lotte" ? normalizeLotteCinemaId(id) : id,
        theater_name: spec.theater_name || id,
        region: spec.region,
      };
    }
    throw new Error("Invalid theater_ids entry.");
  }

  async function resolveTargetTheaters({ theater_ids, theater_query, region, chains, max_theaters }) {
    const warnings = [];
    const cap = Math.min(Math.max(Number(max_theaters) || 25, 1), 60);

    if (Array.isArray(theater_ids) && theater_ids.length > 0) {
      const explicit = theater_ids.map(parseExplicitTheaterSpec);
      return { theaters: explicit.slice(0, cap), warnings };
    }

    const effectiveRegion = region || (!theater_query ? "서울" : undefined);
    if (!region && !theater_query) {
      warnings.push("지역 또는 극장을 지정하지 않아 기본값으로 서울 극장을 조회합니다.");
    }

    const listed = await listTheaters({
      chains,
      region: effectiveRegion,
      query: theater_query,
    });
    warnings.push(...listed.warnings);

    let selected = listed.theaters;
    if (selected.length > cap) {
      warnings.push(
        `조건에 맞는 극장이 ${selected.length}곳이라 상위 ${cap}곳만 조회했습니다. theater_query 또는 theater_ids로 좁혀 주세요.`,
      );
      selected = selected.slice(0, cap);
    }
    return { theaters: selected, warnings };
  }

  async function fetchOneTheaterShowtimes(theater, ymd, ymdDash) {
    if (theater.chain_code === "cgv") {
      return fetchCgvShowtimes(http, theater, ymd);
    }
    if (theater.chain_code === "megabox") {
      return fetchMegaboxShowtimes(http, theater, ymd);
    }
    if (theater.chain_code === "lotte") {
      return fetchLotteShowtimes(http, theater, ymdDash);
    }
    if (theater.chain_code === "cinecube") {
      return fetchCinecubeShowtimes(http, ymdDash);
    }
    return [];
  }

  async function getShowtimes({
    date,
    theater_ids,
    theater_query,
    region,
    chains,
    movie,
    time_from = "00:00",
    time_to = "29:59",
    only_available = false,
    include_sold_out = true,
    max_theaters = 25,
  } = {}) {
    const t0 = Date.now();
    const { ymd, ymdDash } = normalizeDate(date);
    const minLo = timeToMinutes(time_from);
    const minHi = timeToMinutes(time_to);
    if (minLo === null || minHi === null) {
      throw new Error(`Invalid time_from/time_to: "${time_from}" ~ "${time_to}". Use HH:MM.`);
    }

    const { theaters, warnings } = await resolveTargetTheaters({
      theater_ids,
      theater_query,
      region,
      chains,
      max_theaters,
    });

    const rawShowtimes = [];
    const chainFailures = new Map();

    await runWithConcurrency(theaters, 24, async (th) => {
      try {
        const rows = await fetchOneTheaterShowtimes(th, ymd, ymdDash);
        rawShowtimes.push(...rows);
      } catch (err) {
        const label = CHAIN_LABELS[th.chain_code] || th.chain_code;
        const list = chainFailures.get(label) || [];
        list.push(`${th.theater_name || th.theater_id}: ${err.message}`);
        chainFailures.set(label, list);
      }
    });

    for (const [label, errs] of chainFailures.entries()) {
      warnings.push(`${label} ${errs.length}곳 조회 실패 (${errs.slice(0, 3).join("; ")})`);
    }

    const movieNorm = movie ? normalizeText(movie) : "";
    let soldOutCount = 0;

    const filtered = rawShowtimes.filter((row) => {
      if (movieNorm && !normalizeText(row.movie_title).includes(movieNorm)) {
        return false;
      }
      const startMin = timeToMinutes(row.start_time);
      if (startMin === null || startMin < minLo || startMin > minHi) {
        return false;
      }
      const isSoldOut = row.remaining_seats === 0;
      if (isSoldOut) soldOutCount += 1;
      if (only_available && (isSoldOut || row.bookable === false)) {
        return false;
      }
      if (!include_sold_out && isSoldOut) {
        return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      const ta = timeToMinutes(a.start_time) ?? 9999;
      const tb = timeToMinutes(b.start_time) ?? 9999;
      if (ta !== tb) return ta - tb;
      if (a.chain !== b.chain) return a.chain.localeCompare(b.chain, "ko");
      return a.theater_name.localeCompare(b.theater_name, "ko");
    });

    return {
      date: ymdDash,
      elapsed_ms: Date.now() - t0,
      theater_count: theaters.length,
      showtime_count: filtered.length,
      sold_out_count: soldOutCount,
      showtimes: filtered,
      warnings,
    };
  }

  async function searchMovies({
    date,
    region = "서울",
    theater_query,
    chains,
    query,
    max_theaters = 16,
  } = {}) {
    const res = await getShowtimes({
      date,
      region,
      theater_query,
      chains,
      movie: query,
      include_sold_out: true,
      max_theaters,
    });

    const byMovie = new Map();
    for (const s of res.showtimes) {
      const key = normalizeText(s.movie_title);
      if (!key) continue;
      let entry = byMovie.get(key);
      if (!entry) {
        entry = {
          title: s.movie_title,
          rating: s.rating,
          runtime_min: s.runtime_min,
          box_office_rank: s.box_office_rank,
          booking_rate: s.booking_rate,
          formats: new Set(),
          chains: new Set(),
          theaters: new Set(),
          showtime_count: 0,
          available_showtime_count: 0,
          earliest_min: Infinity,
          earliest_time: undefined,
          latest_min: -1,
          latest_time: undefined,
        };
        byMovie.set(key, entry);
      }
      if (!entry.rating && s.rating) entry.rating = s.rating;
      if (!entry.runtime_min && s.runtime_min) entry.runtime_min = s.runtime_min;
      if (entry.box_office_rank === undefined && s.box_office_rank !== undefined) {
        entry.box_office_rank = s.box_office_rank;
      }
      if (entry.booking_rate === undefined && s.booking_rate !== undefined) {
        entry.booking_rate = s.booking_rate;
      }
      if (s.format) entry.formats.add(s.format);
      entry.chains.add(s.chain);
      entry.theaters.add(`${s.chain}:${s.theater_id}`);
      entry.showtime_count += 1;
      if (s.remaining_seats === undefined || s.remaining_seats > 0) {
        if (s.bookable !== false) entry.available_showtime_count += 1;
      }
      const m = timeToMinutes(s.start_time);
      if (m !== null) {
        if (m < entry.earliest_min) {
          entry.earliest_min = m;
          entry.earliest_time = s.start_time;
        }
        if (m > entry.latest_min) {
          entry.latest_min = m;
          entry.latest_time = s.start_time;
        }
      }
    }

    const movies = [...byMovie.values()]
      .map((e) =>
        compactObject({
          title: e.title,
          rating: e.rating,
          runtime_min: e.runtime_min,
          box_office_rank: e.box_office_rank,
          booking_rate: e.booking_rate,
          formats: [...e.formats].sort(),
          chains: [...e.chains].sort(),
          theater_count: e.theaters.size,
          showtime_count: e.showtime_count,
          available_showtime_count: e.available_showtime_count,
          earliest_time: e.earliest_time,
          latest_time: e.latest_time,
        }),
      )
      .sort((a, b) => {
        const ra = a.box_office_rank ?? 9999;
        const rb = b.box_office_rank ?? 9999;
        if (ra !== rb) return ra - rb;
        return b.showtime_count - a.showtime_count;
      });

    return {
      date: res.date,
      region: theater_query ? undefined : region,
      elapsed_ms: res.elapsed_ms,
      scanned_theater_count: res.theater_count,
      movie_count: movies.length,
      movies,
      warnings: res.warnings,
    };
  }

  return {
    listTheaters,
    getShowtimes,
    searchMovies,
  };
}
