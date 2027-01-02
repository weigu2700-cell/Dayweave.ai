import { app, BrowserWindow, protocol, session } from "electron";
import { appOrigin, devOrigin, handle } from "./protocol";

const dev = import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL === devOrigin;
protocol.registerSchemesAsPrivileged([{
  scheme: "dayweave",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}]);

function openWindow() {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    backgroundColor: "#f6f8fb",
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());

  window.webContents.on("will-redirect", (event) => event.preventDefault());
  return window.loadURL(dev ? devOrigin : appOrigin + "/");
}

app.whenReady().then(async () => {
  protocol.handle("dayweave", (request) => handle(request, dev));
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
