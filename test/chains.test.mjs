import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseCgvShowtimes, parseCgvTheaters } from "../mcp/src/chains/cgv.mjs";
import { getCinecubeTheaters, parseCinecubeShowtimes } from "../mcp/src/chains/cinecube.mjs";
import { parseLotteShowtimes, parseLotteTheaters } from "../mcp/src/chains/lotte.mjs";
import { parseMegaboxShowtimes, parseMegaboxTheaters } from "../mcp/src/chains/megabox.mjs";

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("CGV theater and showtime parsers extract rich fields", () => {
  const theaters = parseCgvTheaters(JSON.parse(fixture("cgv-sites.json")));
  assert.equal(theaters.length, 2);
  assert.deepEqual(theaters[0], {
    chain: "CGV",
    chain_code: "cgv",
    theater_id: "0074",
    theater_name: "왕십리",
    region: "서울",
  });

  const rows = parseCgvShowtimes(JSON.parse(fixture("cgv-showtimes.json")), "0074", "20261227");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].actual_start_time, "09:40");
  assert.equal(rows[0].booking_cutoff_time, "09:45");
  assert.equal(rows[0].time_tier, "조조");
  assert.equal(rows[0].format, "2D (더빙)");
  assert.equal(rows[0].rating, "전체관람가");
  assert.equal(rows[0].remaining_seats, 17);
  assert.equal(rows[0].bookable, true);
  assert.match(rows[0].booking_url, /siteNo=0074&scnYmd=20261227/);

  assert.equal(rows[1].is_gv_or_arthouse, true);
  assert.equal(rows[1].event_note, "아트하우스");
  assert.equal(rows[1].remaining_seats, 0);
  assert.equal(rows[1].bookable, false);
});

test("Megabox theater and showtime parsers extract rank, booking rate, runtime, HTML entities", () => {
  const theaters = parseMegaboxTheaters(fixture("megabox-theaters.html"));
  assert.equal(theaters.length, 2);
  assert.equal(theaters[0].theater_id, "1351");
  assert.equal(theaters[0].region, "서울");
  assert.equal(theaters[1].theater_id, "7122");
  assert.equal(theaters[1].area_cd, "55");

  const rows = parseMegaboxShowtimes(JSON.parse(fixture("megabox-showtimes.json")), "1351");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].runtime_min, 150);
  assert.equal(rows[0].box_office_rank, 1);
  assert.equal(rows[0].booking_rate, 29.4);
  assert.equal(rows[0].format, "2D Dolby / Infinity Vision(자막)");
  assert.equal(rows[0].is_gv_or_arthouse, true);
  assert.equal(rows[0].event_note, "GV");
  assert.match(rows[0].booking_url, /brchNo=1351&rpstMovieNo=26078700/);
});

test("Lotte Cinema theater and showtime parsers deduplicate and normalize grade/format", () => {
  const theaters = parseLotteTheaters(JSON.parse(fixture("lotte-theaters.json")));
  assert.equal(theaters.length, 2);
  assert.equal(theaters[0].theater_id, "1|0001|1016");
  assert.equal(theaters[1].region, "경남/부산/울산");

  const rows = parseLotteShowtimes(JSON.parse(fixture("lotte-showtimes.json")), "1|0001|1016");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].rating, "12세이상관람가");
  assert.equal(rows[0].format, "2D · 4K · 돌비애트모스 · 자막");
  assert.equal(rows[0].remaining_seats, 4);
  assert.equal(rows[0].total_seats, 32);
  assert.match(rows[0].booking_url, /cinemaID=1016/);
});

test("Cinecube parser filters by date and extracts rating, runtime, seats", () => {
  assert.equal(getCinecubeTheaters()[0].theater_name, "광화문");
  const rows = parseCinecubeShowtimes(fixture("cinecube-timetable.html"), "2026-12-27");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].movie_title, "유 캔 씨 에브리씽");
  assert.equal(rows[0].rating, "15세 관람가");
  assert.equal(rows[0].runtime_min, 174);
  assert.equal(rows[0].start_time, "16:20");
  assert.equal(rows[0].end_time, "19:14");
  assert.equal(rows[0].remaining_seats, 41);
  assert.equal(rows[0].total_seats, 180);
  assert.equal(rows[0].is_gv_or_arthouse, true);
});
