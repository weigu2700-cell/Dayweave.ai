import { app, BrowserWindow, session } from "electron";
import { appOrigin, devOrigin } from "./protocol";
import { configureSession, createWindow } from "./window";

const dev = import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL === devOrigin;

function openWindow() {
  return createWindow(session.defaultSession).loadURL(dev ? devOrigin : appOrigin + "/");
}

app.whenReady().then(async () => {
  configureSession(session.defaultSession, dev);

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
