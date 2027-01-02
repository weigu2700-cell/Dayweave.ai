import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Redirect } from "./navigation";
import { App } from "./App";
import "@dayweave/workspace/styles.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("找不到桌面应用挂载点");
}

createRoot(root, {
  onCaughtError(error, info) {
    if (!(error instanceof Redirect)) {
      console.error(error, info.componentStack);
    }
  },
}).render(<StrictMode><App /></StrictMode>);
