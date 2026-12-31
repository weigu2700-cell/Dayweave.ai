"use client";

import { LanguagePicker, useText } from "@/lib/i18n/language";

export default function RouteError({ retry }: { retry: () => void }) {
  const { t } = useText();

  return (
    <main className="grid min-h-dvh place-content-center gap-4 px-5">
      <h1>{t("pageUnavailable")}</h1>
      <div className="flex items-center justify-between gap-4">
        <button className="primary" onClick={() => retry()}>{t("reload")}</button>
        <LanguagePicker />
      </div>
    </main>
  );
}
