import { USER_AGENT } from "../http.mjs";
import { compactObject, decodeHtml, formatTime, parseIntOrUndefined } from "../text.mjs";

const LOTTE_URL = "https://www.lottecinema.co.kr/LCWS/Ticketing/TicketingData.aspx";
const EVENT_RE = /GV|무대인사|아르떼|시네마톡/i;

function normalizeLotteGrade(raw) {
  const s = decodeHtml(raw || "").trim();
  if (!s) return undefined;
  if (s === "0" || s.includes("전체")) return "전체관람가";
  if (s === "12") return "12세이상관람가";
  if (s === "15") return "15세이상관람가";
  if (s === "18" || s === "19" || s.includes("청불")) return "청소년관람불가";
  return s;
}

async function lottePost(http, params) {
  const payload = {
    channelType: "HO",
    osType: "W",
    osVersion: USER_AGENT,
    ...params,
  };
  const body = new URLSearchParams({ paramList: JSON.stringify(payload) }).toString();
  const text = await http.requestText(LOTTE_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: "https://www.lottecinema.co.kr/NLCHS/Ticketing",
    },
    body,
  });
  const data = JSON.parse(text);
  if (String(data?.IsOK).toLowerCase() !== "true") {
    throw new Error(`Lotte Cinema API error: ${data?.ResultMessage || "unknown"}`);
  }
  return data;
}

export function parseLotteTheaters(payload) {
  const areaMap = new Map();
  const areaItems = payload?.CinemaDivison?.AreaDivisions?.Items || [];
  for (const area of areaItems) {
    if (area?.DetailDivisionCode) {
      areaMap.set(String(area.DetailDivisionCode), decodeHtml(area.GroupNameKR || "").trim());
    }
  }
  const items = payload?.Cinemas?.Cinemas?.Items || [];
  const theaters = [];
  const seen = new Set();
  for (const c of items) {
    if (Number(c?.DivisionCode) !== 1 || !c?.CinemaID) continue;
    const detailDiv = String(c.DetailDivisionCode || "0001");
    const cid = String(c.CinemaID);
    const fullId = `1|${detailDiv}|${cid}`;
    if (seen.has(fullId)) continue;
    seen.add(fullId);
    theaters.push(
      compactObject({
        chain: "롯데시네마",
        chain_code: "lotte",
        theater_id: fullId,
        theater_name: decodeHtml(c.CinemaNameKR || c.CinemaName || "").trim(),
        region: areaMap.get(detailDiv) || "기타",
        address: decodeHtml(c.CinemaAddrSummary || "").trim() || undefined,
      }),
    );
  }
  return theaters;
}

export async function fetchLotteTheaters(http) {
  const data = await lottePost(http, {
    MethodName: "GetTicketingPageTOBE",
    memberOnNo: "",
  });
  return parseLotteTheaters(data);
}

export function normalizeLotteCinemaId(id) {
  const raw = String(id || "").trim();
  if (raw.includes("|")) return raw;
  return `1|0001|${raw}`;
}

export function parseLotteShowtimes(payload, fullCinemaId) {
  const [div = "1", detailDiv = "0001", cidFromId = ""] = normalizeLotteCinemaId(fullCinemaId).split("|");
  const items = payload?.PlaySeqs?.Items || [];
  const out = [];
  const seen = new Set();

  for (const x of items) {
    if (!x?.StartTime) continue;
    const dedupeKey = `${x.ScreenID}|${x.PlaySequence}|${x.StartTime}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const theaterName = decodeHtml(x.CinemaNameKR || "").trim();
    const title = decodeHtml(x.MovieNameKR || "").trim();
    const screenName = decodeHtml(x.BrandNm_KR || x.ScreenNameKR || "").trim();

    const formatParts = [];
    for (const part of [
      x.FilmNameKR,
      x.AccompanyTypeNameKR,
      x.FourDTypeNameKR,
      x.SoundTypeNameKR && x.SoundTypeNameKR !== "일반사운드" ? x.SoundTypeNameKR : null,
      x.TranslationDivisionNameKR,
    ]) {
      const cleaned = decodeHtml(part || "").trim();
      if (cleaned && !formatParts.includes(cleaned)) {
        formatParts.push(cleaned);
      }
    }

    const remaining = parseIntOrUndefined(x.BookingSeatCount);
    const total = parseIntOrUndefined(x.TotalSeatCount);
    const bookable = x.IsBookingYN === "Y" && (remaining === undefined || remaining > 0);
    const isGvOrArthouse = EVENT_RE.test(`${title} ${screenName}`) ? true : undefined;
    const cid = String(x.CinemaID || cidFromId);

    out.push(
      compactObject({
        chain: "롯데시네마",
        chain_code: "lotte",
        theater_id: `${div}|${detailDiv}|${cid}`,
        theater_name: theaterName,
        screen_name: screenName,
        movie_title: title,
        start_time: formatTime(x.StartTime),
        end_time: formatTime(x.EndTime),
        time_tier: decodeHtml(x.SequenceNoGroupNameKR || "").trim() || undefined,
        format: formatParts.join(" · ") || undefined,
        rating: normalizeLotteGrade(x.ViewGradeNameKR),
        remaining_seats: remaining,
        total_seats: total,
        bookable,
        is_gv_or_arthouse: isGvOrArthouse,
        booking_url: `https://www.lottecinema.co.kr/NLCHS/Cinema/Detail?divisionCode=${encodeURIComponent(div)}&detailDivisionCode=${encodeURIComponent(detailDiv)}&cinemaID=${encodeURIComponent(cid)}`,
      }),
    );
  }
  return out;
}

export async function fetchLotteShowtimes(http, theater, ymdDash) {
  const fullId = normalizeLotteCinemaId(theater.theater_id);
  const data = await lottePost(http, {
    MethodName: "GetPlaySequence",
    playDate: ymdDash,
    cinemaID: fullId,
    representationMovieCode: "",
  });
  return parseLotteShowtimes(data, fullId);
}
