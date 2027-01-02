"use client";

import type { Message } from "@/lib/i18n/messages";
import { LanguagePicker, useText } from "@/lib/i18n";
import { LoaderCircle } from "lucide-react";
import { redirect } from "@platform/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@dayweave/ui/web/button";
import { Brand } from "@dayweave/ui/web/brand";
import { routes } from "@/config/routes";
import { useSession } from "./session/SessionProvider";
import { ApiError } from "@/lib/api/client";
import { login, sendCode, type Session } from "./api/session";
import { LoginPostcard } from "./components/LoginPostcard";

const field = [
  "h-12 rounded-[10px] border-slate-300 text-[15px] placeholder:text-slate-500",
  "focus:border-blue-500 focus:outline-hidden focus:ring-3 focus:ring-blue-500/10",
].join(" ");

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
  const [pending, setPending] = useState<"code" | "login" | null>(null);
  const [error, setError] = useState<Message | "">("");

  const codeInput = useRef<HTMLInputElement>(null);
  const sent = wait > 0;

  useEffect(() => {
    if (sent) {
      codeInput.current?.focus();
    }
  }, [sent]);

  useEffect(() => {
    if (!wait) {
      return;
    }

    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function submit(verify: boolean) {
    setError("");
    setPending(verify ? "login" : "code");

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
      setPending(null);
    }
  }

  return (
    <main className="grid min-h-dvh bg-white text-slate-900 lg:grid-cols-2">
      <section className="grid min-w-0 grid-rows-[auto_1fr] p-6 sm:p-10">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <Brand />
          <LanguagePicker />
        </header>
        <form
          className="w-full max-w-[23rem] min-w-0 place-self-center py-12"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(true);
          }}
        >
          <h1 className="text-[30px] font-semibold">{t("loginTitle")}</h1>
          <p className="mt-2 text-sm text-slate-500">{t("firstLogin")}</p>
          <fieldset disabled={pending !== null} className="mt-8 grid min-w-0 gap-5">
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="email">{t("testEmail")}</label>
                <span id="domain" className="text-xs text-slate-500">{t("testOnly")}</span>
              </div>
              <input
                id="email"
                aria-describedby="domain"
                className={field}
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
            </div>
            <div>
              <label htmlFor="code">{t("emailCode")}</label>
              <div className="relative mt-2">
                <Button
                  className="absolute inset-y-0.5 right-0.5 bg-transparent px-3 font-medium text-blue-700
                    tabular-nums outline-blue-600 enabled:hover:bg-blue-50 disabled:text-slate-500 disabled:opacity-100"
                  busy={pending === "code"}
                  disabled={!email.trim() || sent}
                  onClick={() => submit(false)}
                >
                  {pending === "code" ? t("sendingCode") : sent ? t("resend", { seconds: wait }) : t("sendCode")}
                </Button>
                <input
                  id="code"
                  ref={codeInput}
                  className={`${field} mt-0 pr-32 tracking-widest tabular-nums placeholder:tracking-normal`}
                  placeholder={t("digits")}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              </div>
            </div>
            <Button
              className="mt-2 flex h-12 items-center justify-center gap-2 rounded-[10px] bg-[#366bea] text-base
                text-white outline-blue-600 enabled:hover:bg-[#295dd3] enabled:active:bg-blue-800"
              type="submit"
              busy={pending === "login"}
            >
              {pending === "login" && <LoaderCircle aria-hidden size={17} className="motion-safe:animate-spin" />}
              {pending === "login" ? t("signingIn") : t("signIn")}
            </Button>
          </fieldset>
          <div className="mt-4 min-h-11 text-center">
            {error ? (
              <p role="alert">{t(error)}</p>
            ) : sent && (
              <p role="status" className="text-slate-600">{t("checkInbox")}</p>
            )}
          </div>
        </form>
      </section>
      <LoginPostcard />
    </main>
  );
}
