import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";

const PLUGIN_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json";
const MCP_SCHEMA_URL = "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json";

async function loadSchema(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`schema fetch failed ${response.status} ${url}`);
  }
  return response.json();
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

export async function validateManifests() {
  const plugin = readJson("plugin.json");
  const mcp = readJson("mcp.json");
  const mcpCursor = readJson("mcp.cursor.json");
  const cursor = readJson(".cursor-plugin/plugin.json");
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const [pluginSchema, mcpSchema] = await Promise.all([
    loadSchema(PLUGIN_SCHEMA_URL),
    loadSchema(MCP_SCHEMA_URL),
  ]);
  const validatePlugin = ajv.compile(pluginSchema);
  const validateMcp = ajv.compile(mcpSchema);
  const errors = [];

  if (!validatePlugin(plugin)) {
    errors.push(`plugin.json: ${ajv.errorsText(validatePlugin.errors)}`);
  }
  if (!validateMcp(mcp)) {
    errors.push(`mcp.json: ${ajv.errorsText(validateMcp.errors)}`);
  }
  if (!validateMcp(mcpCursor)) {
    errors.push(`mcp.cursor.json: ${ajv.errorsText(validateMcp.errors)}`);
  }
  if (Object.hasOwn(plugin, "displayName")) {
    errors.push("plugin.json must not put displayName at the root");
  }
  const displayName = plugin.extensions?.["com.cursor.plugin"]?.displayName;
  if (!displayName || cursor.displayName !== displayName) {
    errors.push("cursor manifest displayName drifted from the agent extension");
  }
  if (plugin.name !== cursor.name || plugin.version !== cursor.version) {
    errors.push("plugin.json and .cursor-plugin/plugin.json name/version mismatch");
  }
  if (cursor.mcpServers !== "./mcp.cursor.json") {
    errors.push('.cursor-plugin/plugin.json mcpServers must point to "./mcp.cursor.json"');
  }
  const server = mcp.mcpServers?.["korean-cinema"];
  if (server?.type !== "stdio" || server.command !== "node") {
    errors.push("mcp.json server must be stdio node");
  }
  if (JSON.stringify(server?.args) !== JSON.stringify(["${PLUGIN_ROOT}/mcp/server.mjs"])) {
    errors.push("mcp.json args must use ${PLUGIN_ROOT}/mcp/server.mjs");
  }
  const mcpText = JSON.stringify(mcp);
  if (mcpText.includes("${CURSOR_PLUGIN_ROOT}") || mcpText.includes("${PLUGIN_DATA}")) {
    errors.push("mcp.json must not use CURSOR_PLUGIN_ROOT or PLUGIN_DATA");
  }
  const cursorServer = mcpCursor.mcpServers?.["korean-cinema"];
  if (cursorServer?.type !== "stdio" || cursorServer.command !== "node") {
    errors.push("mcp.cursor.json server must be stdio node");
  }
  if (JSON.stringify(cursorServer?.args) !== JSON.stringify(["${CURSOR_PLUGIN_ROOT}/mcp/server.mjs"])) {
    errors.push("mcp.cursor.json args must use ${CURSOR_PLUGIN_ROOT}/mcp/server.mjs");
  }
  const mcpCursorText = JSON.stringify(mcpCursor);
  if (mcpCursorText.includes("${PLUGIN_ROOT}") || mcpCursorText.includes("${PLUGIN_DATA}")) {
    errors.push("mcp.cursor.json must not use PLUGIN_ROOT or PLUGIN_DATA");
  }
  if (!existsSync("skills/korean-cinema-showtimes/SKILL.md")) {
    errors.push("missing skills/korean-cinema-showtimes/SKILL.md");
  }
  return errors;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (invokedDirectly) {
  const errors = await validateManifests();
  if (errors.length > 0) {
    for (const error of errors) console.error(error);
    process.exit(1);
  }
  console.log("plugin.json, .cursor-plugin/plugin.json, mcp.json, and mcp.cursor.json are valid");
}
