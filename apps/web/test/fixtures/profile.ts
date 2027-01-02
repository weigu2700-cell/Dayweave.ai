import type { Profile, ProfileUpdate } from "@dayweave/contracts/auth";
import { expect, type Page, network } from "./client";

export async function mockProfile(page: Page) {
  const initial: Profile = {
    email: "test@example.test", nickname: "", avatarColor: "indigo", theme: "system", accent: "indigo",
    language: null, calendarView: "week", reduceMotion: false, version: 1,
  };
  const profiles = new Map<string, Profile>();

  await network(page).route("**/api/auth/profile", (route) => {
    const request = route.request();
    const session = request.headers().authorization;

    if (!session) {
      return route.fulfill({ status: 401 });
    }

    const current = profiles.get(session) ?? initial;

    if (request.method() === "GET") {
      return route.fulfill({ json: current });
    }

    expect(request.method()).toBe("PATCH");
    const patch: ProfileUpdate = request.postDataJSON();
    expect(patch.version).toBe(current.version);
    const next = { ...current, ...patch, version: current.version + 1 };
    profiles.set(session, next);
    return route.fulfill({ json: next });
  });
}

export async function switchLanguage(page: Page, target: "en" | "zh") {
  const toEnglish = target === "en";
  await page.getByRole("button", { name: toEnglish ? "设置" : "Settings", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: toEnglish ? "语言" : "Language" }).selectOption(target);
  await expect(dialog.getByRole("status")).toHaveText(toEnglish ? "Synced" : "已同步");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
}
