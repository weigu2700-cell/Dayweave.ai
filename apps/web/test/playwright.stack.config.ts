import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

export default defineConfig(base, { testDir: "./stack", workers: 1, globalTimeout: 180_000 });
