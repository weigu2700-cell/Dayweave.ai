import { net } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const appOrigin = "dayweave://app";
export const devOrigin = "http://127.0.0.1:5173";
const methods = ["GET", "POST", "PATCH", "DELETE"];
const allowed = ["authorization", "content-type"];
const reject = () => new Response(null, { status: 403 });

async function proxy(request: Request, url: URL, dev: boolean, send: typeof fetch) {
  const { method, headers } = request;
  const origin = headers.get("origin");

  // Electron 自定义协议可能省略 Origin。开发模式只接受固定入口的精确来源。
  const expected = dev ? devOrigin : appOrigin;

  if (origin !== null ? origin !== expected : dev && request.referrer !== devOrigin + "/") {
    return reject();
  }

  const output = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });

  if (dev) {
    output.set("Access-Control-Allow-Origin", devOrigin);
    output.set("Access-Control-Expose-Headers", "X-Request-ID");

    if (method === "OPTIONS") {
      const names = headers.get("access-control-request-headers")?.toLowerCase().split(",") ?? [];

      if (
        !methods.includes(headers.get("access-control-request-method") ?? "") ||
        names.some((name) => !allowed.includes(name.trim()))
      ) {
        return reject();
      }

      output.set("Access-Control-Allow-Methods", methods.join(", "));
      output.set("Access-Control-Allow-Headers", allowed.join(", "));
      return new Response(null, { status: 204, headers: output });
    }
  }

  if (!methods.includes(method)) {
    return reject();
  }

  if (
    request.body &&
    (!(method === "POST" || method === "PATCH") || headers.get("content-type") !== "application/json")
  ) {
    return reject();
  }

  // 只把客户端契约中的两个头送往固定本机地址，禁止 Cookie 和重定向。
  const input = new Headers();

  for (const name of allowed) {
    const value = headers.get(name);

    if (value) {
      input.set(name, value);
    }
  }

  try {
    const response = await send("http://127.0.0.1:4000" + url.pathname + url.search, {
      method,
      headers: input,
      redirect: "error",
      signal: request.signal,
      body: request.body ? await request.arrayBuffer() : undefined,
    });

    for (const name of ["content-type", "x-request-id"]) {
      const value = response.headers.get(name);

      if (value) {
        output.set(name, value);
      }
    }

    return new Response(response.body, { status: response.status, headers: output });
  } catch {
    return Response.error();
  }
}

export async function handle(request: Request, dev: boolean, send = fetch) {
  const url = new URL(request.url);

  if (!request.url.startsWith(appOrigin + "/") || url.host !== "app") {
    return reject();
  }

  // API 路径仅由普通标识符组成，不解码或拼接来自页面的任意文件路径。
  if (/^\/api(?:\/[a-zA-Z0-9_-]+)+$/.test(url.pathname)) {
    return proxy(request, url, dev, send);
  }

  if (dev || request.method !== "GET") {
    return reject();
  }

  const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);

  if (file !== "index.html" && !/^assets\/[\w.-]+\.[\w]+$/.test(file)) {
    return reject();
  }

  const resource = await net.fetch(pathToFileURL(join(__dirname, "../renderer", file)).href);

  if (file !== "index.html") {
    return resource;
  }

  // 生产窗口不允许开发热更新脚本和 WebSocket 连接。
  const headers = new Headers(resource.headers);
  headers.set("Content-Security-Policy", "script-src 'self'; connect-src 'self'; frame-ancestors 'none'");
  return new Response(resource.body, { headers, status: resource.status });
}
