export const TOOL_DEFINITIONS = [
  {
    name: "list_theaters",
    description:
      "CGV·메가박스·롯데시네마·씨네큐브 전국 극장 목록을 동적으로 조회하고 체인·지역·극장명/주소 키워드로 검색합니다. 세션 내 메모리 캐시를 사용합니다.",
    inputSchema: {
      type: "object",
      properties: {
        chain: {
          type: "string",
          enum: ["cgv", "megabox", "lotte", "cinecube"],
          description: "단일 체인 필터 (생략 시 4사 전체)",
        },
        chains: {
          type: "array",
          items: { type: "string", enum: ["cgv", "megabox", "lotte", "cinecube"] },
          description: "복수 체인 필터 (예: ['cgv', 'megabox'])",
        },
        region: {
          type: "string",
          description: "지역 필터 (예: 서울, 경기, 인천, 부산, 대구, 대전, 광주, 강원, 제주)",
        },
        query: {
          type: "string",
          description: "극장명 또는 주소 검색어 (쉼표로 복수 지정 가능, 예: 왕십리,코엑스,월드타워)",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_showtimes",
    description:
      "선택한 극장·지역·체인·날짜·영화·시간대의 실시간 상영시간표, 잔여석, 관람등급, 러닝타임, 포맷, 조조/일반/심야 구분, 본편 시작 시각(CGV), 예매 직행 링크를 4사 병렬 호출로 조회합니다.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "조회 날짜 (YYYY-MM-DD 또는 YYYYMMDD, 기본값: 오늘 KST)",
        },
        theater_ids: {
          type: "array",
          items: {
            oneOf: [
              { type: "string" },
              {
                type: "object",
                properties: {
                  chain: { type: "string", enum: ["cgv", "megabox", "lotte", "cinecube"] },
                  theater_id: { type: "string" },
                  theater_name: { type: "string" },
                  region: { type: "string" },
                },
                required: ["chain", "theater_id"],
              },
            ],
          },
          description:
            "정확한 극장 ID 목록 (예: ['cgv:0074', 'megabox:1351', 'lotte:1|0001|1016', 'cinecube']). list_theaters 결과로 얻을 수 있습니다.",
        },
        theater_query: {
          oneOf: [
            { type: "string" },
            { type: "array", items: { type: "string" } },
          ],
          description: "동적 극장 검색어 (예: ['왕십리', '용산', '코엑스', '광화문'] 또는 '강남')",
        },
        region: {
          type: "string",
          description: "지역 필터 (예: 서울, 경기, 부산). theater_ids/theater_query 모두 생략 시 기본 서울",
        },
        chains: {
          type: "array",
          items: { type: "string", enum: ["cgv", "megabox", "lotte", "cinecube"] },
          description: "조회할 체인 목록 (기본값: 4사 전체)",
        },
        movie: {
          type: "string",
          description: "영화 제목 필터 (공백·기호 무시 부분 일치)",
        },
        time_from: {
          type: "string",
          description: "시작 시각 하한 HH:MM (기본값: 00:00)",
        },
        time_to: {
          type: "string",
          description: "시작 시각 상한 HH:MM (기본값: 29:59, 심야 24시 이후 지원)",
        },
        only_available: {
          type: "boolean",
          description: "예매 가능하고 잔여석이 1석 이상인 회차만 반환 (기본값: false)",
        },
        include_sold_out: {
          type: "boolean",
          description: "매진(잔여석 0석) 회차 포함 여부 (기본값: true)",
        },
        max_theaters: {
          type: "integer",
          minimum: 1,
          maximum: 60,
          description: "한 번에 조회할 최대 극장 수 (기본값: 25, 최대 60)",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "search_movies",
    description:
      "특정 날짜·지역(또는 극장)에서 현재 상영 중인 영화 목록과 메타데이터(박스오피스 순위·예매율, 관람등급, 러닝타임, 지원 포맷, 상영 극장 수·회차 수)를 집계합니다.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "조회 날짜 (YYYY-MM-DD 또는 YYYYMMDD, 기본값: 오늘 KST)",
        },
        region: {
          type: "string",
          description: "지역 필터 (기본값: 서울)",
        },
        theater_query: {
          oneOf: [
            { type: "string" },
            { type: "array", items: { type: "string" } },
          ],
          description: "특정 극장 키워드로 범위 제한 (예: ['용산', '코엑스', '월드타워'])",
        },
        chains: {
          type: "array",
          items: { type: "string", enum: ["cgv", "megabox", "lotte", "cinecube"] },
          description: "조회할 체인 목록 (기본값: 4사 전체)",
        },
        query: {
          type: "string",
          description: "영화 제목 부분 검색어",
        },
        max_theaters: {
          type: "integer",
          minimum: 1,
          maximum: 60,
          description: "스캔할 최대 극장 수 (기본값: 16)",
        },
      },
      additionalProperties: false,
    },
  },
];

export async function dispatchToolCall(service, name, args = {}) {
  if (name === "list_theaters") {
    return service.listTheaters(args);
  }
  if (name === "get_showtimes") {
    return service.getShowtimes(args);
  }
  if (name === "search_movies") {
    return service.searchMovies(args);
  }
  throw new Error(`Unknown tool: ${name}`);
}
