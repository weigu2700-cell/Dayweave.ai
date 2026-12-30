import { useState } from "react";
import { ApiError } from "@/lib/http/client";
import { joinFamily } from "../api/invitations";

type JoinProps = {
  token: string;
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: (id: string, completed: string) => Promise<void>;
};

export function JoinFamily({ token, run, refresh }: JoinProps) {
  const [error, setError] = useState("");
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
      <summary>加入家庭</summary>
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
              await refresh(id, "已加入家庭");
            } catch (cause) {
              if (!(cause instanceof ApiError)) {
                throw cause;
              }

              if (cause.status === 409) {
                setError("你已在这个家庭中。");
              } else if (cause.status === 404) {
                setError("邀请已失效，请索取新邀请码。");
              } else if (cause.status === 400) {
                setError("请检查邀请码和称呼。");
              } else {
                throw cause;
              }
            }
          });
        }}
      >
        <label>
          邀请码
          <input name="token" spellCheck={false} placeholder="粘贴家人发来的邀请码" required />
        </label>
        <label>
          加入后的称呼
          <input name="displayName" required placeholder="家人怎么称呼你" />
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">确认加入</button>
      </form>
    </details>
  );
}
