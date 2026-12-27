import { compactObject, decodeHtml, formatTime, parseIntOrUndefined } from "../text.mjs";

export const CGV_HEADERS = {
  Referer: "https://cgv.co.kr/cnm/movieBook/cinema",
};

const GV_ARTHOUSE_RE = /GV|무대인사|라이브톡|아트하우스|시네마톡/i;

export function parseCgvTheaters(payload) {
  const data = payload?.data || {};
  const regionMap = new Map();
  for (const r of data.regionInfo || []) {
    if (r?.comCdval) {
      regionMap.set(String(r.comCdval), decodeHtml(r.comCdvalNm || ""));
    }
  }
  const theaters = [];
  for (const site of data.siteInfo || []) {
    if (!site?.siteNo) continue;
    const rawName = decodeHtml(site.siteNm || "").trim();
    const name = rawName.startsWith("CGV ") ? rawName.slice(4).trim() : rawName;
    theaters.push({
      chain: "CGV",
      chain_code: "cgv",
      theater_id: String(site.siteNo),
      theater_name: name,
      region: regionMap.get(String(site.regnGrpCd || "")) || "기타",
    });
  }
  return theaters;
}

export async function fetchCgvTheaters(http) {
  const text = await http.requestText(
    "https://cgv.co.kr/api/v1/content/site/searchAllRegionAndSite?coCd=A420",
    { headers: CGV_HEADERS },
  );
  return parseCgvTheaters(JSON.parse(text));
}

export function parseCgvShowtimes(payload, siteNo, ymd) {
  const items = payload?.data || [];
  const out = [];
  for (const x of items) {
    if (!x?.scnsrtTm) continue;
    const rawSite = decodeHtml(x.siteNm || "").trim();
    const theaterName = rawSite.startsWith("CGV ") ? rawSite.slice(4).trim() : rawSite;
    const title = decodeHtml(x.movNm || x.prodNm || "").trim();
    const prodNm = decodeHtml(x.prodNm || "").trim();
    const screenName = decodeHtml(x.scnsNm || x.expoScnsNm || "").trim();

    const baseFmt = decodeHtml(x.movkndDsplNm || "").trim();
    const subDiv = decodeHtml(x.sbtdivNm || "").trim();
    let format = baseFmt;
    if (subDiv && !baseFmt.includes(subDiv)) {
      format = baseFmt ? `${baseFmt} (${subDiv})` : subDiv;
    }

    const remaining = parseIntOrUndefined(x.frSeatCnt);
    const total = parseIntOrUndefined(x.stcnt);
    const isArthouse = x.arthsYn === "Y";
    const hasEventMarker = GV_ARTHOUSE_RE.test(`${prodNm} ${screenName}`);
    const isGvOrArthouse = isArthouse || hasEventMarker ? true : undefined;
    const eventNote = isArthouse
      ? "아트하우스"
      : hasEventMarker
        ? (prodNm.match(GV_ARTHOUSE_RE)?.[0] || screenName.match(GV_ARTHOUSE_RE)?.[0])
        : undefined;

    const bookable = x.cntlYn === "Y" ? false : remaining === 0 ? false : true;
    const resolvedSiteNo = String(x.siteNo || siteNo);
    const resolvedYmd = String(x.scnYmd || ymd);

    out.push(
      compactObject({
        chain: "CGV",
        chain_code: "cgv",
        theater_id: resolvedSiteNo,
        theater_name: theaterName,
        screen_name: screenName,
        movie_title: title,
        start_time: formatTime(x.scnsrtTm),
        end_time: formatTime(x.scnendTm),
        actual_start_time: formatTime(x.rlMovStartTm),
        booking_cutoff_time: formatTime(x.salEndTm),
        time_tier: decodeHtml(x.salsTznNm || "").trim() || undefined,
        format: format || undefined,
        rating: decodeHtml(x.cratgClsNm || "").trim() || undefined,
        remaining_seats: remaining,
        total_seats: total,
        bookable,
        is_gv_or_arthouse: isGvOrArthouse,
        event_note: eventNote,
        booking_url: `https://cgv.co.kr/cnm/movieBook/cinema?siteNo=${encodeURIComponent(resolvedSiteNo)}&scnYmd=${encodeURIComponent(resolvedYmd)}`,
      }),
    );
  }
  return out;
}

export async function fetchCgvShowtimes(http, theater, ymd) {
  const siteNo = String(theater.theater_id);
  const url = `https://cgv.co.kr/api/v1/booking/searchMovScnInfo?coCd=A420&siteNo=${encodeURIComponent(siteNo)}&scnYmd=${encodeURIComponent(ymd)}&rtctlScopCd=08`;
  const text = await http.requestText(url, { headers: CGV_HEADERS });
  return parseCgvShowtimes(JSON.parse(text), siteNo, ymd);
}
