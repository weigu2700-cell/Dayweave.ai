import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n/language";
import { useState } from "react";
import { ApiError } from "@/lib/http/client";
import { joinFamily } from "../api/invitations";

type JoinProps = {
  token: string;
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: (id: string, completed: Message) => Promise<void>;
};

export function JoinFamily({ token, run, refresh }: JoinProps) {
  const { t } = useText();
  const [error, setError] = useState<Message | "">("");
  return (
    <details
      className="panel"
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          event.currentTarget.querySelector("form")?.reset();
          setError("");
        }
      }}
    >
      <summary>{t("joinFamily")}</summary>
      <form
        className="mt-4 grid gap-4"
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          setError("");

          void run(async () => {
            try {
              const id = await joinFamily(token, new FormData(form));
              form.reset();
              form.closest("details")?.removeAttribute("open");
              await refresh(id, "joined");
            } catch (cause) {
              if (!(cause instanceof ApiError)) {
                throw cause;
              }

              if (cause.status === 409) {
                setError("alreadyJoined");
              } else if (cause.status === 404) {
                setError("invalidInvite");
              } else if (cause.status === 400) {
                setError("checkInvite");
              } else {
                throw cause;
              }
            }
          });
        }}
      >
        <label>
          {t("inviteCode")}
          <input name="token" spellCheck={false} placeholder={t("pasteCode")} required />
        </label>
        <label>
          {t("joinedName")}
          <input name="displayName" required placeholder={t("nameHint")} />
        </label>
        {error && <p role="alert">{t(error)}</p>}
        <button className="primary">{t("confirmJoin")}</button>
      </form>
    </details>
  );
}
