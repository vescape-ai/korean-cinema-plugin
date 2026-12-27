import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createCinemaService, matchesRegion } from "../mcp/src/service.mjs";

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

function makeMockHttp({ failMegabox = false } = {}) {
  const calls = [];
  return {
    calls,
    async requestText(url, opts = {}) {
      calls.push(url);
      if (url.includes("searchAllRegionAndSite")) return fixture("cgv-sites.json");
      if (url.includes("searchMovScnInfo")) return fixture("cgv-showtimes.json");
      if (url.includes("TicketingData.aspx")) {
        const body = String(opts.body || "");
        if (body.includes("GetTicketingPageTOBE")) return fixture("lotte-theaters.json");
        return fixture("lotte-showtimes.json");
      }
      if (url.includes("cinecube.co.kr")) return fixture("cinecube-timetable.html");
      throw new Error(`Unexpected requestText URL: ${url}`);
    },
    async hedgedRequestText(url) {
      calls.push(url);
      if (failMegabox) throw new Error("TLS handshake stalled");
      if (url.includes("/theater/list")) return fixture("megabox-theaters.html");
      if (url.includes("schedulePage.do")) return fixture("megabox-showtimes.json");
      throw new Error(`Unexpected hedgedRequestText URL: ${url}`);
    },
  };
}

test("region matching handles cross-chain naming differences", () => {
  assert.equal(matchesRegion("부산/울산", "부산"), true);
  assert.equal(matchesRegion("부산/대구/경상", "부산"), true);
  assert.equal(matchesRegion("경남/부산/울산", "부산"), true);
  assert.equal(matchesRegion("서울", "부산"), false);
});

test("listTheaters dynamically discovers theaters and caches per session", async () => {
  const http = makeMockHttp();
  const svc = createCinemaService({ http });

  const busan = await svc.listTheaters({ region: "부산" });
  assert.equal(busan.count, 3);
  assert.deepEqual(busan.warnings, []);
  const firstCallCount = http.calls.length;

  const seoul = await svc.listTheaters({ region: "서울" });
  assert.equal(seoul.count, 4);
  assert.equal(http.calls.length, firstCallCount, "expected cached theater lists on second call");
});

test("getShowtimes isolates partial chain failure and applies filters cleanly", async () => {
  const http = makeMockHttp({ failMegabox: true });
  const svc = createCinemaService({ http });

  const res = await svc.getShowtimes({
    date: "2026-12-27",
    region: "서울",
    time_from: "16:00",
    time_to: "20:00",
  });

  assert.equal(res.showtime_count, 3); // Cinecube 16:20, Lotte 18:00, CGV 19:10 (sold out)
  assert.equal(res.sold_out_count, 1);
  assert.equal(res.warnings.length, 1);
  assert.match(res.warnings[0], /메가박스/);

  const availOnly = await svc.getShowtimes({
    date: "2026-12-27",
    region: "서울",
    time_from: "16:00",
    time_to: "20:00",
    only_available: true,
  });
  assert.equal(availOnly.showtime_count, 2);

  const byMovie = await svc.getShowtimes({
    date: "2026-12-27",
    region: "서울",
    movie: "유캔씨에브리씽",
  });
  assert.equal(byMovie.showtime_count, 2);
});

test("searchMovies aggregates metadata across chains and sorts by box office rank", async () => {
  const http = makeMockHttp();
  const svc = createCinemaService({ http });

  const res = await svc.searchMovies({ date: "2026-12-27", region: "서울" });
  assert.equal(res.movie_count, 3);
  assert.equal(res.movies[0].title, "어벤져스: 둠스데이");
  assert.equal(res.movies[0].box_office_rank, 1);
  assert.equal(res.movies[0].booking_rate, 29.4);
  assert.equal(res.movies[0].runtime_min, 150);
  assert.deepEqual(res.movies[0].chains, ["롯데시네마", "메가박스"]);
});
