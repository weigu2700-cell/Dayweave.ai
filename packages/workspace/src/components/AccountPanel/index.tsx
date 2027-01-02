"use client";

import { createContext, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, CircleUserRound, CloudCheck, Monitor, Moon, Settings, Sun, X } from "lucide-react";
import { useLocalLanguage, WorkspaceLanguage, useText } from "@/lib/i18n";
import { useProfile } from "@/lib/hooks/useProfile";
import styles from "./index.module.css";

type Page = "accountProfile" | "accountSettings";
type Account = ReturnType<typeof useProfile> & {
  open: (page: Page) => void;
  language: "zh" | "en" | "auto";
  demo: boolean;
};
const Context = createContext<Account | null>(null);
const shades = { indigo: "#5c61d8", teal: "#0e8979", rose: "#c84e74", amber: "#b46d16" };
const colors = ["indigo", "teal", "rose", "amber"] as const;

export function useAccount() {
  const account = use(Context);

  if (!account) {
    throw new Error("Missing AccountProvider");
  }

  return account;
}

export function AccountProvider({ token, expire, children }: { token?: string; expire: () => void; children: ReactNode }) {
  const state = useProfile(token, expire);
  const { profile } = state;
  const local = useLocalLanguage();
  const language = profile?.language ?? local;
  const [page, open] = useState<Page>();
  const theme = profile?.theme ?? "system";

  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      dataset.theme = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      dataset.accent = profile?.accent ?? "indigo";
      dataset.reduceMotion = String(!!profile?.reduceMotion);
    };

    apply();
    media.addEventListener("change", apply);

    return () => {
      media.removeEventListener("change", apply);
      delete dataset.theme;
      delete dataset.accent;
      delete dataset.reduceMotion;
    };
  }, [theme, profile?.accent, profile?.reduceMotion]);

  return (
    <Context value={{ ...state, language, open, demo: !token }}>
      <WorkspaceLanguage choice={language} change={(language) => state.change({ language })}>
        {children}
        {page && <AccountPanel page={page} close={() => open(undefined)} />}
      </WorkspaceLanguage>
    </Context>
  );
}

function Portrait() {
  const { profile } = useAccount();
  const name = profile?.nickname || profile?.email || "·";
  return <span className={styles.portrait} style={{ background: shades[profile?.avatarColor ?? "indigo"] }}>
    {Array.from(name.trim())[0]?.toUpperCase()}
  </span>;
}

export function AccountButtons() {
  const { t } = useText();
  const { open, status } = useAccount();
  return (
    <>
      <button className={styles.trigger} aria-label={t("accountSettings")} title={t("accountSettings")} onClick={() => open("accountSettings")}>
        <Settings size={19} />
        {(status === "failed" || status === "conflict") && <i />}
      </button>
      <button className={styles.trigger} aria-label={t("accountProfile")} title={t("accountProfile")} onClick={() => open("accountProfile")}>
        <Portrait />
      </button>
    </>
  );
}

function Swatches({ field }: { field: "avatarColor" | "accent" }) {
  const { profile, change } = useAccount();
  const { t } = useText();
  return (
    <div className={styles.row}>
      {t(field)}
      <div className={styles.swatches}>
        {colors.map((color) => <button key={color} style={{ background: shades[color] }} aria-label={t(color)} title={t(color)}
          aria-pressed={profile?.[field] === color} onClick={() => change({ [field]: color })}>
          {profile?.[field] === color && <Check size={16} />}
        </button>)}
      </div>
    </div>
  );
}

function Preferences() {
  const { profile, language, change } = useAccount();
  const { t } = useText();
  const themes = [["system", Monitor], ["light", Sun], ["dark", Moon]] as const;
  return (
    <>
      <div className={styles.themes}>
        {themes.map(([mode, Icon]) => (
          <button key={mode} aria-pressed={profile?.theme === mode} onClick={() => change({ theme: mode })}>
            <span data-preview={mode}><i /><i /><i /></span>
            <Icon size={15} />{t(mode)}
          </button>
        ))}
      </div>
      <Swatches field="accent" />
      <label className={styles.row}>{t("language")}
        <select aria-label={t("language")} value={language} onChange={({ target: { value } }) =>
          change({ language: value === "zh" || value === "en" ? value : "auto" })}>
          <option value="auto">{t("automatic")}</option>
          <option value="zh">简体中文</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className={styles.row}>{t("defaultCalendar")}
        <select value={profile?.calendarView} onChange={(event) => change({ calendarView: event.target.value === "members" ? "members" : "week" })}>
          <option value="week">{t("calendarWeek")}</option>
          <option value="members">{t("calendarMembers")}</option>
        </select>
      </label>
      <div className={styles.row}>{t("reduceMotion")}
        <button className={styles.toggle} role="switch" aria-label={t("reduceMotion")} aria-checked={!!profile?.reduceMotion}
          onClick={() => change({ reduceMotion: !profile?.reduceMotion })}><i /></button>
      </div>
    </>
  );
}

function AccountPanel({ page, close }: { page: Page; close: () => void }) {
  const { profile, status, demo, open, change, retry } = useAccount();
  const { t } = useText();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draftName, setDraftName] = useState<string>();

  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  const failed = status === "failed" || status === "conflict";

  return (
    <dialog ref={dialog} aria-labelledby="account-title" className={styles.panel} onCancel={close}
      onClick={(event) => event.target === event.currentTarget && close()}>
      <div className={styles.shell}>
        <nav>
          <strong>DayWeave</strong>
          <button aria-pressed={page === "accountProfile"} onClick={() => open("accountProfile")}><CircleUserRound size={17} />{t("accountProfile")}</button>
          <button aria-pressed={page === "accountSettings"} onClick={() => open("accountSettings")}><Settings size={17} />{t("accountSettings")}</button>
        </nav>
        <section>
          <header><h2 id="account-title">{t(page)}</h2><button aria-label={t("close")} onClick={close}><X size={18} /></button></header>
          {profile && <fieldset disabled={status === "conflict"}>
            {page === "accountSettings" ? <Preferences /> : (
              <>
                <div className={styles.identity}>
                  <Portrait />
                  <div><strong>{profile.nickname || t("me")}</strong><p>{profile.email}</p></div>
                </div>
                <label>{t("nickname")}
                  <input value={draftName ?? profile.nickname}
                    onBlur={() => setDraftName(undefined)}
                    onChange={(event) => {
                      // 与接口一致，按 Unicode 码点限制昵称长度。
                      const nickname = Array.from(event.target.value).slice(0, 50).join("");
                      setDraftName(nickname);
                      change({ nickname });
                    }} />
                </label>
                <p className={styles.hint}>{t("nicknameHint")}</p>
                <Swatches field="avatarColor" />
              </>
            )}
          </fieldset>}
          {failed ? <footer role="alert">
            {t(status === "conflict" ? "profileConflict" : "profileFailure")}
            <button onClick={retry}>{t(status === "conflict" || !profile ? "reload" : "retrySave")}</button>
          </footer> : <footer role="status"><CloudCheck size={15} />
            {t(status !== "ready" ? "syncing" : demo ? "profileDemo" : "profileSynced")}
          </footer>}
        </section>
      </div>
    </dialog>
  );
}
