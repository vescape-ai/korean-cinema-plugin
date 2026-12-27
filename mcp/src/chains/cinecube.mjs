import { compactObject, decodeHtml, formatTime, parseIntOrUndefined } from "../text.mjs";

export const CINECUBE_THEATER = {
  chain: "씨네큐브",
  chain_code: "cinecube",
  theater_id: "cinecube",
  theater_name: "광화문",
  region: "서울",
  address: "서울 종로구 새문안로 68 흥국생명빌딩 B2",
};

export function getCinecubeTheaters() {
  return [{ ...CINECUBE_THEATER }];
}

export function parseCinecubeShowtimes(html, ymdDash) {
  const movieMeta = [];
  const titleRe = /class="text-8370c29b">([^<]+)</g;
  for (const m of html.matchAll(titleRe)) {
    const pos = m.index ?? 0;
    const title = decodeHtml(m[1]).trim();
    const snippet = html.slice(pos, pos + 500);
    const gradeMatch = snippet.match(/alt="([^"]*관람[^"]*|전체[^"]*)"/);
    const runtimeMatch = snippet.match(/class="text-f30beeb6">\s*(\d+)분/);
    movieMeta.push({
      pos,
      title,
      rating: gradeMatch ? decodeHtml(gradeMatch[1]).trim() : undefined,
      runtime_min: runtimeMatch ? parseIntOrUndefined(runtimeMatch[1]) : undefined,
    });
  }

  const out = [];
  const btnRe = /<button class="[^"]*reservation-btn([^"]*)"([^>]*)>([\s\S]*?)<\/button>/g;
  for (const m of html.matchAll(btnRe)) {
    const btnPos = m.index ?? 0;
    const attrs = m[2] || "";
    const inner = m[3] || "";

    const dateAttr = attrs.match(/data-date="([0-9-]+)"/);
    if (dateAttr && dateAttr[1] !== ymdDash) continue;

    let meta = { title: "", rating: undefined, runtime_min: undefined };
    for (const candidate of movieMeta) {
      if (candidate.pos < btnPos) meta = candidate;
      else break;
    }

    const timeRange = inner.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
    const startAttr = attrs.match(/data-start-time="([0-9:]+)"/);
    if (!timeRange && !startAttr) continue;

    const screenMatch = inner.match(/text-54b17343">([^<]*)</);
    const remainMatch = inner.match(/text-9d0e5638">\s*(\d+)\s*</);
    const totalMatch = inner.match(/text-fc2fd3af">\s*(\d+)석/);

    const remaining = remainMatch ? parseIntOrUndefined(remainMatch[1]) : undefined;
    const total = totalMatch ? parseIntOrUndefined(totalMatch[1]) : undefined;
    const isGv = /GV|토크|시네토크/i.test(`${meta.title} ${inner}`);
    const isDisabled = /disabled/i.test(attrs) || /sold|end/i.test(m[1] || "");

    out.push(
      compactObject({
        chain: "씨네큐브",
        chain_code: "cinecube",
        theater_id: CINECUBE_THEATER.theater_id,
        theater_name: CINECUBE_THEATER.theater_name,
        screen_name: screenMatch ? decodeHtml(screenMatch[1]).trim() : "",
        movie_title: meta.title,
        start_time: formatTime(startAttr ? startAttr[1] : timeRange[1]),
        end_time: timeRange ? formatTime(timeRange[2]) : undefined,
        rating: meta.rating,
        runtime_min: meta.runtime_min,
        remaining_seats: remaining,
        total_seats: total,
        bookable: !isDisabled && (remaining === undefined || remaining > 0),
        is_gv_or_arthouse: true,
        event_note: isGv ? "예술영화전용관 · GV" : "예술영화전용관",
        booking_url: `https://www.cinecube.co.kr/cinema/time-table?date=${encodeURIComponent(ymdDash)}`,
      }),
    );
  }
  return out;
}

export async function fetchCinecubeShowtimes(http, ymdDash) {
  const html = await http.requestText(
    `https://www.cinecube.co.kr/cinema/time-table?date=${encodeURIComponent(ymdDash)}`,
    { timeout: 8000 },
  );
  return parseCinecubeShowtimes(html, ymdDash);
}
