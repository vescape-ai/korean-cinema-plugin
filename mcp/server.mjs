#!/usr/bin/env node
import path from "node:path";
import readline from "node:readline";
import { pathToFileURL } from "node:url";
import { createCinemaService } from "./src/service.mjs";
import { dispatchToolCall, TOOL_DEFINITIONS } from "./src/tools.mjs";

const SERVER_INFO = {
  name: "korean-cinema",
  version: "0.1.0",
};

const DEFAULT_PROTOCOL_VERSION = "2024-11-05";

export function createJsonRpcHandler(service = createCinemaService()) {
  return async function handleMessage(msg) {
    if (!msg || typeof msg !== "object") {
      return {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Invalid Request" },
      };
    }

    const { id, method, params } = msg;

    // Notifications (no id) must not receive a JSON-RPC response
    if (id === undefined || id === null) {
      return null;
    }

    try {
      if (method === "initialize") {
        const clientVersion = params?.protocolVersion;
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: typeof clientVersion === "string" ? clientVersion : DEFAULT_PROTOCOL_VERSION,
            capabilities: {
              tools: {},
            },
            serverInfo: SERVER_INFO,
          },
        };
      }

      if (method === "ping") {
        return { jsonrpc: "2.0", id, result: {} };
      }

      if (method === "tools/list") {
        return {
          jsonrpc: "2.0",
          id,
          result: {
            tools: TOOL_DEFINITIONS,
          },
        };
      }

      if (method === "tools/call") {
        const toolName = params?.name;
        const toolArgs = params?.arguments || {};
        try {
          const data = await dispatchToolCall(service, toolName, toolArgs);
          return {
            jsonrpc: "2.0",
            id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify(data),
                },
              ],
            },
          };
        } catch (err) {
          return {
            jsonrpc: "2.0",
            id,
            result: {
              isError: true,
              content: [
                {
                  type: "text",
                  text: JSON.stringify({ error: err.message || String(err) }),
                },
              ],
            },
          };
        }
      }

      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32603, message: err.message || "Internal error" },
      };
    }
  };
}

export function startStdioServer(service = createCinemaService()) {
  const handleMessage = createJsonRpcHandler(service);
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", async (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        `${JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        })}\n`,
      );
      return;
    }
    const response = await handleMessage(parsed);
    if (response) {
      process.stdout.write(`${JSON.stringify(response)}\n`);
    }
  });
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  startStdioServer();
}
