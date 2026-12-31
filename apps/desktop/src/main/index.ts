import { app, BrowserWindow, session } from "electron";
import { join } from "node:path";

function openWindow() {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    backgroundColor: "#f6f8fb",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());

  if (import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL === "http://127.0.0.1:5173") {
    return window.loadURL(process.env.ELECTRON_RENDERER_URL);
  }

  return window.loadFile(join(__dirname, "../renderer/index.html"));
}

app.whenReady().then(async () => {
  session.defaultSession.setPermissionCheckHandler(() => false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void openWindow();
    }
  });

  await openWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
