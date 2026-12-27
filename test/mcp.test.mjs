import assert from "node:assert/strict";
import test from "node:test";
import { createJsonRpcHandler } from "../mcp/server.mjs";

test("MCP JSON-RPC handler supports initialize, notifications, tools/list, and tools/call", async () => {
  const mockService = {
    async listTheaters(args) {
      return { count: 1, theaters: [{ chain: "씨네큐브", theater_id: "cinecube" }], args };
    },
    async getShowtimes() {
      return { date: "2026-12-27", showtime_count: 0, showtimes: [], warnings: [] };
    },
    async searchMovies() {
      return { date: "2026-12-27", movie_count: 0, movies: [], warnings: [] };
    },
  };

  const handle = createJsonRpcHandler(mockService);

  const init = await handle({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05" },
  });
  assert.equal(init.result.serverInfo.name, "korean-cinema");

  const notif = await handle({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(notif, null);

  const list = await handle({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(list.result.tools.length, 3);

  const call = await handle({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "list_theaters", arguments: { chain: "cinecube" } },
  });
  const payload = JSON.parse(call.result.content[0].text);
  assert.equal(payload.count, 1);

  const badCall = await handle({
    jsonrpc: "2.0",
    id: 4,
    method: "tools/call",
    params: { name: "nonexistent", arguments: {} },
  });
  assert.equal(badCall.result.isError, true);
});
