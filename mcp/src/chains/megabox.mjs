import {
  compactObject,
  decodeHtml,
  formatTime,
  parseFloatOrUndefined,
  parseIntOrUndefined,
} from "../text.mjs";

const MEGABOX_AREA_CODES = {
  서울: "10",
  경기: "30",
  인천: "35",
  "대전/충청/세종": "45",
  "부산/대구/경상": "55",
  "광주/전라": "65",
  강원: "70",
  제주: "80",
};

const EVENT_RE = /GV|무대인사|필름소사이어티|클래식소사이어티|토크/i;

export function parseMegaboxTheaters(html) {
  const theaters = [];
  const seen = new Set();
  const blockRe = /<button[^>]*class="sel-city"[^>]*>([^<]+)<\/button>([\s\S]*?)<\/div>/g;

  for (const match of html.matchAll(blockRe)) {
    const region = decodeHtml(match[1]).trim();
    const blockHtml = match[2];
    const itemRe = /<li[^>]*data-brch-no="(\d+)"[^>]*>[\s\S]*?<a[^>]*>([^<]+)<\/a>/g;
    for (const item of blockHtml.matchAll(itemRe)) {
      const id = item[1].trim();
      const name = decodeHtml(item[2]).trim();
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      theaters.push({
        chain: "메가박스",
        chain_code: "megabox",
        theater_id: id,
        theater_name: name,
        region,
        area_cd: MEGABOX_AREA_CODES[region] || "10",
      });
    }
  }
  return theaters;
}

export async function fetchMegaboxTheaters(http) {
  const html = await http.hedgedRequestText("https://www.megabox.co.kr/theater/list", {
    headers: { Referer: "https://www.megabox.co.kr/" },
  });
  return parseMegaboxTheaters(html);
}

export function parseMegaboxShowtimes(payload, brchNo) {
  const list = payload?.megaMap?.movieFormList || [];
  const out = [];
  for (const x of list) {
    if (!x?.playStartTime) continue;
    const resolvedBrchNo = String(x.brchNo || brchNo);
    const title = decodeHtml(x.rpstMovieNm || x.movieNm || "").trim();
    const theaterName = decodeHtml(x.brchNm || "").trim();
    const screenName = decodeHtml(x.theabExpoNm || "").trim();
    const format = decodeHtml(x.playKindNm || "").trim();
    const eventDiv = decodeHtml(x.eventDivCdNm || "").trim();
    const isGvOrArthouse =
      Boolean(eventDiv) || EVENT_RE.test(`${title} ${screenName}`) ? true : undefined;

    const rank = parseIntOrUndefined(x.boxoRank);
    const bookingRate = parseFloatOrUndefined(x.boxoBokdRt);
    const remaining = parseIntOrUndefined(x.restSeatCnt);
    const total = parseIntOrUndefined(x.totSeatCnt);
    const bookable =
      x.bokdAbleAt === "Y" && x.brchBokdUnableAt !== "Y" && (remaining === undefined || remaining > 0);

    const rpstMovieNo = x.rpstMovieNo ? String(x.rpstMovieNo) : "";
    const bookingUrl = rpstMovieNo
      ? `https://www.megabox.co.kr/booking?brchNo=${encodeURIComponent(resolvedBrchNo)}&rpstMovieNo=${encodeURIComponent(rpstMovieNo)}`
      : `https://www.megabox.co.kr/theater/time?brchNo=${encodeURIComponent(resolvedBrchNo)}`;

    out.push(
      compactObject({
        chain: "메가박스",
        chain_code: "megabox",
        theater_id: resolvedBrchNo,
        theater_name: theaterName,
        screen_name: screenName,
        movie_title: title,
        start_time: formatTime(x.playStartTime),
        end_time: formatTime(x.playEndTime),
        time_tier: decodeHtml(x.playTyCdNm || "").trim() || undefined,
        format: format || undefined,
        rating: decodeHtml(x.admisClassCdNm || "").trim() || undefined,
        runtime_min: parseIntOrUndefined(x.moviePlayTime),
        box_office_rank: rank && rank > 0 ? rank : undefined,
        booking_rate: bookingRate !== undefined && bookingRate >= 0 ? bookingRate : undefined,
        remaining_seats: remaining,
        total_seats: total,
        bookable,
        is_gv_or_arthouse: isGvOrArthouse,
        event_note: eventDiv || undefined,
        booking_url: bookingUrl,
      }),
    );
  }
  return out;
}

export async function fetchMegaboxShowtimes(http, theater, ymd) {
  const brchNo = String(theater.theater_id);
  const areaCd = theater.area_cd || MEGABOX_AREA_CODES[theater.region] || "10";
  const body = JSON.stringify({
    masterType: "brch",
    brchNo,
    firstAt: "Y",
    playDe: ymd,
    brchNo1: brchNo,
    areaCd,
  });
  const text = await http.hedgedRequestText(
    "https://www.megabox.co.kr/on/oh/ohc/Brch/schedulePage.do",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json;charset=UTF-8",
        Referer: "https://www.megabox.co.kr/booking/timetable",
      },
      body,
    },
  );
  return parseMegaboxShowtimes(JSON.parse(text), brchNo);
}
