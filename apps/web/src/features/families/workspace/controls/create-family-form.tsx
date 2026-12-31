import { FormSection } from "@/components/form-section";
import { useText } from "@/lib/i18n/language";
import { createFamily } from "../../api/families";
import type { useWorkspace } from "../../hooks/use-workspace";

type CreateFamilyProps = Pick<ReturnType<typeof useWorkspace>, "run" | "refresh"> & {
  token: string;
  empty: boolean;
};

export function CreateFamilyForm({ token, empty, run, refresh }: CreateFamilyProps) {
  const { t } = useText();
  return (
    <FormSection standalone={empty} title={t("newFamily")}>
      <form
        className="mt-4 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;

          void run(async () => {
            const id = await createFamily(token, new FormData(form));
            form.reset();
            form.closest("details")?.removeAttribute("open");
            await refresh(id, "created");
          });
        }}
      >
        <label>
          {t("familyName")}
          <input name="name" placeholder={t("familyExample")} required />
        </label>
        <label>
          {t("myName")}
          <input name="displayName" placeholder={t("nameHint")} required />
        </label>
        <button className="primary">{t("createFamily")}</button>
      </form>
    </FormSection>
  );
}
