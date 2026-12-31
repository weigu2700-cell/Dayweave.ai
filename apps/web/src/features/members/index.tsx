import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n/language";
import { useState } from "react";
import type { FamilyMemberSummary, FamilySummary } from "@dayweave/contracts";
import { createMemberLabel } from "@dayweave/ui";
import { Avatar } from "@dayweave/ui/web/avatar";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { memberApi } from "./api/members";
import { permissions } from "./utils/permissions";

const avatarColors = [
  "bg-mint text-pine",
  "bg-orange-100 text-orange-900",
  "bg-indigo-100 text-indigo-900",
  "bg-amber-100 text-amber-900",
];

type MemberProps = {
  token: string;
  family: FamilySummary;
  members: FamilyMemberSummary[];
  run: (action: () => Promise<void>) => Promise<void>;
  refresh: (id?: string, completed?: Message) => Promise<void>;
};

export function Members({ token, family, members, run, refresh }: MemberProps) {
  const { t } = useText();
  const api = memberApi(token, family);
  const [form, setForm] = useState<FamilyMemberSummary | "add" | null>(null);
  const editing = form === "add" ? null : form;

  const label = createMemberLabel(members);

  function remove(member: FamilyMemberSummary) {
    void run(async () => {
      await api.remove(member.memberId);

      if (editing?.memberId === member.memberId) {
        setForm(null);
      }

      await refresh(family.familyId, "removed");
    });
  }

  function leave() {
    void run(async () => {
      await api.leave();
      await refresh(undefined, "left");
    });
  }

  return (
    <section className="grid min-w-0 gap-4">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl">
          {t("members")} <span className="ml-1 text-base text-muted">{members.length}</span>
        </h2>
        {family.role === "owner" && !form && (
          <button className="primary" onClick={() => setForm("add")}>
            <span aria-hidden="true">＋ </span>{t("addMember")}
          </button>
        )}
      </div>
      <ul className="panel divide-y divide-line px-3 py-0 sm:px-6">
        {members.map((member) => {
          const allowed = permissions(family, member);
          const color = avatarColors[member.memberId.charCodeAt(0) % avatarColors.length];

          return (
            <li key={member.memberId} className="flex flex-wrap items-center gap-1 py-3">
              <Avatar
                decorative
                name={member.displayName}
                size={36}
                className={`mr-2 font-semibold ${color}`}
              />
              <div className="mr-auto min-w-0 flex-1 basis-16 wrap-anywhere">
                <strong>
                  {label(member)}
                  {allowed.self && t("self")}
                </strong>
                <p className="mt-0.5 text-xs text-muted">
                  {member.hasAccount ? t(member.role) : t("noAccount")}
                </p>
              </div>
              {allowed.rename && (
                <button className="bg-transparent px-2" onClick={() => setForm(member)}>
                  {t("rename")}
                </button>
              )}
              {allowed.remove && (
                <ConfirmAction
                  label={t("remove")}
                  title={t("removeTitle")}
                  description={t("removePrompt", { name: label(member), family: family.name })}
                  cancelLabel={t("cancel")}
                  confirmLabel={t("confirmRemove")}
                  onConfirm={() => remove(member)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {form && (
        <form
          key={editing?.memberId ?? "add"}
          className="panel flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const input = new FormData(event.currentTarget).get("displayName");

            if (typeof input !== "string") {
              return;
            }

            void run(async () => {
              if (editing) {
                await api.rename(editing.memberId, input);
              } else {
                await api.add(input);
              }

              setForm(null);
              await refresh(family.familyId, editing ? "renamed" : "added");
            });
          }}
        >
          <label className="min-w-0 flex-1 basis-40 break-all">
            {editing ? t("renamePrompt", { name: label(editing) }) : t("addUnlinked")}
            <input
              autoFocus
              name="displayName"
              defaultValue={editing?.displayName}
              required
              placeholder={t("displayName")}
            />
          </label>
          <button className="primary">{editing ? t("save") : t("addMember")}</button>
          <button type="button" onClick={() => setForm(null)}>
            {t("cancel")}
          </button>
        </form>
      )}
      <p className="text-sm leading-relaxed text-muted">{t("renameHint")}</p>
      {family.role === "member" && (
        <div className="justify-self-start">
          <ConfirmAction
            label={t("leave")}
            title={t("leaveTitle")}
            description={t("leavePrompt", { family: family.name })}
            cancelLabel={t("cancel")}
            confirmLabel={t("confirmLeave")}
            onConfirm={leave}
          />
        </div>
      )}
    </section>
  );
}
