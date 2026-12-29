# korean-cinema-plugin

Real-time Korean movie theater showtimes (CGV, Megabox, Lotte Cinema, Cinecube) as a zero-dependency stdio MCP server + Cursor/Agent skill plugin.

CGV·메가박스·롯데시네마·씨네큐브 4사 공개 예매 엔드포인트에서 **로그인·API 키 없이** 전국 극장 검색과 실시간 상영시간표·잔여석·영화 메타·예매 직행 링크를 병렬 조회하는 팀 마켓플레이스 플러그인입니다.

## 데이터 모양 (Data Shape)

- `Theater = { chain, chain_code, theater_id, theater_name, region, address? }`
- `Showtime = { chain, chain_code, theater_id, theater_name, screen_name, movie_title, start_time, end_time?, actual_start_time?, booking_cutoff_time?, time_tier?, format?, rating?, runtime_min?, box_office_rank?, booking_rate?, remaining_seats?, total_seats?, bookable?, is_gv_or_arthouse?, event_note?, booking_url }`
- `MovieSummary = { title, rating?, runtime_min?, box_office_rank?, booking_rate?, formats[], chains[], theater_count, showtime_count, available_showtime_count, earliest_time, latest_time }`

## MCP 도구

| 도구 | 설명 | 주요 입력 |
|---|---|---|
| `list_theaters` | 4사 전국 극장 동적 조회(세션 내 30분 캐시) | `chain` / `chains`, `region`, `query` |
| `get_showtimes` | 실시간 상영시간표·잔여석·메타·예매 링크 병렬 조회 | `date`, `theater_ids`, `theater_query`, `region`, `chains`, `movie`, `time_from`, `time_to`, `only_available`, `include_sold_out` |
| `search_movies` | 날짜·지역별 현재 상영작 목록 및 박스오피스·포맷 집계 | `date`, `region`, `theater_query`, `chains`, `query` |

## 특징

- **무의존성(Zero runtime dependencies):** Node.js 20+ 표준 라이브러리(`node:https`, `node:readline`)만 사용합니다.
- **무인증·무과금:** 별도 API 키나 로그인이 필요 없습니다.
- **전국 동적 조회:** 하드코딩된 극장 목록 없이 4사 공개 극장 목록 API/페이지에서 전국 극장을 동적으로 탐색합니다.
- **메가박스 TLS 보완 및 장애 격리:** 일부 리눅스 환경에서 간헐적으로 멈추는 메가박스 TLS 핸드셰이크를 hedged parallel request로 보완하며, 한 체인이 지연/실패해도 나머지 체인 결과는 `warnings`와 함께 정상 반환합니다.

## 설치 (Claude Code · Codex CLI)

### Claude Code

```text
/plugin marketplace add vescape-ai/korean-cinema-plugin
/plugin install korean-cinema@korean-cinema-plugin
```

```bash
claude plugin marketplace add vescape-ai/korean-cinema-plugin
claude plugin install korean-cinema@korean-cinema-plugin
```

### Codex CLI

```bash
codex plugin marketplace add vescape-ai/korean-cinema-plugin
codex plugin add korean-cinema@korean-cinema-plugin
```

Codex CLI 안에서 `/plugins`로 설치할 수도 있으며, 설치 후 새 세션을 시작합니다.

> **Codex CLI 제한 사항:** 루트 `mcp.json`이 Cursor용 `${CURSOR_PLUGIN_ROOT}`를 쓰므로 Codex 플러그인 설치만으로는 스킬만 로드되고 번들 stdio MCP 서버는 기동에 실패합니다. Codex에서 MCP 도구까지 쓰려면 저장소를 로컬에 받은 뒤 별도 이름으로 등록하세요.
>
> ```bash
> codex mcp add korean-cinema-local -- node /절대/경로/korean-cinema-plugin/mcp/server.mjs
> ```

## 로컬 검증

```bash
npm ci
npm test
npm run validate
npm run handshake
```

## 라이선스

MIT
