import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

test("manifests and SKILL.md are consistent and zero-dependency at runtime", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const plugin = JSON.parse(readFileSync(new URL("../plugin.json", import.meta.url), "utf8"));
  const cursor = JSON.parse(readFileSync(new URL("../.cursor-plugin/plugin.json", import.meta.url), "utf8"));
  const mcp = JSON.parse(readFileSync(new URL("../mcp.json", import.meta.url), "utf8"));
  const mcpCursor = JSON.parse(readFileSync(new URL("../mcp.cursor.json", import.meta.url), "utf8"));
  const skill = readFileSync(new URL("../skills/korean-cinema-showtimes/SKILL.md", import.meta.url), "utf8");

  assert.equal(pkg.dependencies, undefined, "runtime must stay zero-dependency");
  assert.equal(plugin.name, "korean-cinema");
  assert.equal(cursor.name, plugin.name);
  assert.equal(cursor.version, plugin.version);
  assert.equal(cursor.mcpServers, "./mcp.cursor.json");
  assert.equal(mcp.mcpServers["korean-cinema"].command, "node");
  assert.deepEqual(mcp.mcpServers["korean-cinema"].args, ["${PLUGIN_ROOT}/mcp/server.mjs"]);
  assert.equal(mcpCursor.mcpServers["korean-cinema"].command, "node");
  assert.deepEqual(mcpCursor.mcpServers["korean-cinema"].args, ["${CURSOR_PLUGIN_ROOT}/mcp/server.mjs"]);
  assert.match(skill, /^---\nname: korean-cinema-showtimes\n/);
  assert.match(skill, /get_showtimes/);
  assert.match(skill, /list_theaters/);
  assert.match(skill, /search_movies/);
});
