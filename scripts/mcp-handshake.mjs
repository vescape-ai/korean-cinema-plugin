import { spawn } from "node:child_process";
import readline from "node:readline";

const child = spawn(process.execPath, ["mcp/server.mjs"], {
  stdio: ["pipe", "pipe", "pipe"],
});

let stderr = "";
child.stderr.on("data", (chunk) => {
  stderr += chunk.toString("utf8");
});

const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
const pending = new Map();

rl.on("line", (line) => {
  const msg = JSON.parse(line);
  if (msg.id !== undefined && pending.has(msg.id)) {
    const resolve = pending.get(msg.id);
    pending.delete(msg.id);
    resolve(msg);
  }
});

function send(msg) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for id=${msg.id}`)), 5000);
    pending.set(msg.id, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
    child.stdin.write(`${JSON.stringify(msg)}\n`);
  });
}

try {
  const initRes = await send({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "handshake-check", version: "1.0.0" },
    },
  });
  if (!initRes.result?.serverInfo?.name) {
    throw new Error(`Invalid initialize response: ${JSON.stringify(initRes)}`);
  }

  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

  const listRes = await send({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/list",
    params: {},
  });
  const toolNames = (listRes.result?.tools || []).map((t) => t.name).sort();
  const expected = ["get_showtimes", "list_theaters", "search_movies"];
  if (JSON.stringify(toolNames) !== JSON.stringify(expected)) {
    throw new Error(`Unexpected tools: ${JSON.stringify(toolNames)}`);
  }

  console.log(`MCP stdio handshake OK (${initRes.result.serverInfo.name}@${initRes.result.serverInfo.version}): ${toolNames.join(", ")}`);
} finally {
  child.kill();
  if (stderr.trim()) {
    console.error("server stderr:", stderr);
  }
}
