"use client";

import type { Message } from "@/lib/i18n/messages";
import { LanguagePicker, useText } from "@/lib/i18n/language";
import { redirect } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@dayweave/ui/web/brand";
import { routes } from "@/config/routes";
import { useSession } from "../session/session-provider";
import { ApiError } from "@/lib/http/client";
import { login, sendCode, type Session } from "../api/session";
import styles from "./login.module.css";

export function Login() {
  const { session, signIn } = useSession();

  if (session) {
    redirect(routes.families);
  }

  return <LoginForm onLogin={signIn} />;
}

function LoginForm({ onLogin }: { onLogin: (session: Session) => void }) {
  const { t } = useText();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | "">("");

  useEffect(() => {
    if (!wait) {
      return;
    }

    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit(verify: boolean) {
    setError("");
    setBusy(true);

    try {
      if (verify) {
        onLogin(await login(email, code));
      } else {
        await sendCode(email);
        setWait(60);
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        setError("invalidCode");
      } else if (cause instanceof ApiError && cause.status === 400) {
        setError("invalidEmail");
      } else {
        setError("loginFailed");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-6 sm:p-10">
      <section className="grid w-full max-w-[60rem] overflow-hidden rounded-3xl border border-line bg-white shadow-xl shadow-ink/5 md:grid-cols-2">
        <div className={styles.sunset} aria-hidden="true" />
        <form
          className="mx-auto w-full max-w-md min-w-0 self-center px-5 py-8 sm:p-10"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(true);
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2"><Brand /><LanguagePicker /></div>
          <h1 className="mt-8 font-display text-3xl">{t("loginTitle")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("firstLogin")}</p>
          <fieldset disabled={busy} className="mt-7 grid min-w-0 gap-5">
            <label>
              {t("testEmail")}
              <input
                type="email"
                autoComplete="email"
                placeholder="alex@example.test"
                required
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setCode("");
                  setWait(0);
                  setError("");
                }}
              />
            </label>
            <div className="flex min-w-0 items-end gap-2">
              <label className="min-w-0 flex-1">
                {t("emailCode")}
                <input
                  className="px-2.5 tabular-nums"
                  placeholder={t("digits")}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </label>
              <button
                className="h-12 px-3 sm:px-4"
                type="button"
                disabled={!email.trim() || wait > 0}
                onClick={() => submit(false)}
              >
                {wait ? t("resend", { seconds: wait }) : t("sendCode")}
              </button>
            </div>
            {wait > 0 && <p role="status">{t("checkInbox")}</p>}
            {error && <p role="alert">{t(error)}</p>}
            <button className="primary mt-1 h-12 text-base" type="submit">
              {busy ? t("wait") : t("signIn")}
            </button>
          </fieldset>
          <p className="mt-5 text-center text-xs leading-relaxed text-muted">
            {t("testOnly")}
          </p>
        </form>
      </section>
    </main>
  );
}
