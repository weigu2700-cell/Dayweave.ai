import { app, session, type BrowserWindow } from "electron";
import { randomUUID } from "node:crypto";
import { appOrigin } from "../src/main/protocol";
import { configureSession, createWindow } from "../src/main/window";

// 仅测试构建使用该入口。macOS 不显示 Dock 图标，同时允许创建隐藏窗口。
if (process.platform === "darwin") {
  app.setActivationPolicy("accessory");
}

// 如果后续代码意外显示或激活测试窗口，立即收起并终止本轮。
app.on("browser-window-created", (_, window) => {
  const stop = () => {
    window.hide();
    app.exit(1);
  };

  window.once("show", stop);
  window.once("focus", stop);
});

// 最后一扇窗口销毁后保留主进程，由 Playwright worker 统一退出。
app.on("window-all-closed", () => undefined);

function transport(relay: BrowserWindow): typeof fetch {
  return async (input, init) => {
    const request = new Request(input, init);

    if (new URL(request.url).origin !== "http://127.0.0.1:4000" || relay.isDestroyed()) {
      return Response.error();
    }

    const options = {
      method: request.method,
      headers: Object.fromEntries(request.headers),
      body: request.body ? await request.text() : undefined,
      credentials: "omit",
      redirect: "error",
    };
    const result = await relay.webContents.executeJavaScript(
      `fetch(${JSON.stringify(request.url)}, ${JSON.stringify(options)}).then(async res => ({
        status: res.status, headers: Object.fromEntries(res.headers), text: await res.text()
      }))`,
    );
    return new Response(result.text || null, { status: result.status, headers: result.headers });
  };
}

// 只有主进程中的测试驱动可以发起此事件。每个账号都有独立的内存分区及 HTTP 出口。
const events: NodeJS.EventEmitter = app;

events.on("dayweave:test-open", (relay?: BrowserWindow) => {
  const target = session.fromPartition("test-" + randomUUID(), { cache: false });
  configureSession(target, false, relay ? transport(relay) : fetch);
  const window = createWindow(target, true);

  window.once("closed", () => {
    target.protocol.unhandle("dayweave");
  });

  void window.loadURL(relay ? "about:blank" : appOrigin + "/");
});
