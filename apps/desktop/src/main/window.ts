import { BrowserWindow, protocol, type Session } from "electron";
import { handle } from "./protocol";

protocol.registerSchemesAsPrivileged([{
  scheme: "dayweave",
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}]);

export function configureSession(target: Session, dev: boolean, send?: typeof fetch) {
  target.protocol.handle("dayweave", (request) => handle(request, dev, send));
  target.setPermissionCheckHandler(() => false);
  target.setPermissionRequestHandler((_contents, _permission, respond) => respond(false));
}

export function createWindow(target: Session, hidden = false) {
  const window = new BrowserWindow({
    width: 1120,
    height: 760,
    backgroundColor: "#f6f8fb",
    show: !hidden,
    focusable: !hidden,
    skipTaskbar: hidden,
    webPreferences: {
      session: target,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: !hidden,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("will-redirect", (event) => event.preventDefault());
  return window;
}
