import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./globals.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("找不到桌面应用挂载点");
}

createRoot(root).render(<StrictMode><App /></StrictMode>);
