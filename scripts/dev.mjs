import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createServer as createViteServer } from "vite";
import { createApi } from "../backend/api.mjs";
import { createLocalStore } from "../backend/store-local.mjs";

// Load .env for local development if it exists. Values are never printed.
const envFile = resolve(process.cwd(), ".env");
if (existsSync(envFile)) {
  try {
    const lines = readFileSync(envFile, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const index = trimmed.indexOf("=");
      if (index === -1) continue;
      const key = trimmed.slice(0, index).trim();
      let value = trimmed.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (key && process.env[key] === undefined) process.env[key] = value;
    }
  } catch {
    console.warn("Could not read .env; using the current environment.");
  }
}

// Use DEV_PORT so a host-provided PORT variable cannot collide with other tools.
const PORT = Number(process.env.DEV_PORT || 5173);
const HOST = "127.0.0.1";
const api = createApi(createLocalStore());

function readBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 6 * 1024 * 1024) {
        reject(new Error("Request body is too large."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBody(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleApi(req, res) {
  try {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((item) => headers.append(key, item));
      else headers.set(key, value);
    }
    const hasBody = !["GET", "HEAD"].includes(req.method || "GET");
    const body = hasBody ? await readBody(req) : undefined;
    const url = `http://${req.headers.host || `${HOST}:${PORT}`}${req.url || "/"}`;
    const request = new Request(url, {
      method: req.method,
      headers,
      body,
    });
    const response = await api(request);
    res.statusCode = response.status;
    const cookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : response.headers.get("set-cookie")
          ? [response.headers.get("set-cookie")]
          : [];
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() !== "set-cookie") res.setHeader(key, value);
    });
    if (cookies.length) res.setHeader("set-cookie", cookies);
    const payload = Buffer.from(await response.arrayBuffer());
    res.end(payload);
  } catch (error) {
    console.error("Dev API error:", error.message);
    if (!res.headersSent) {
      res.statusCode = error.message.includes("too large") ? 413 : 500;
      res.setHeader("content-type", "application/json; charset=utf-8");
    }
    res.end(
      JSON.stringify({
        error: error.message.includes("too large") ? "too_large" : "server_error",
        message: "The request could not be completed.",
      }),
    );
  }
}

let vite;
const httpServer = createServer(async (req, res) => {
  const path = req.url || "/";
  if (path === "/api" || path.startsWith("/api/") || path.startsWith("/api?")) {
    await handleApi(req, res);
    return;
  }
  return vite.middlewares(req, res, () => {
    res.statusCode = 404;
    res.setHeader("content-type", "text/plain; charset=utf-8");
    res.end("Not found");
  });
});

vite = await createViteServer({
  server: {
    middlewareMode: true,
    hmr: { server: httpServer },
  },
  appType: "spa",
});

httpServer.listen(PORT, HOST, () => {
  console.log(`DocuSlate dev server: http://${HOST}:${PORT}`);
  console.log("Local data file: .data/store.json");
});
