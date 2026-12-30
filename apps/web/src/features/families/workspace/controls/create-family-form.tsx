import { createFamily } from "../../api/families";
import type { useWorkspace } from "../../hooks/use-workspace";

type CreateFamilyProps = Pick<ReturnType<typeof useWorkspace>, "run" | "refresh"> & {
  token: string;
  empty: boolean;
};

export function CreateFamilyForm({ token, empty, run, refresh }: CreateFamilyProps) {
  return (
    <details className="panel" open={empty}>
      <summary>创建新家庭</summary>
      <form
        className="mt-4 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;

          void run(async () => {
            const id = await createFamily(token, new FormData(form));
            form.reset();
            form.closest("details")?.removeAttribute("open");
            await refresh(id, "家庭已创建");
          });
        }}
      >
        <label>
          家庭名称
          <input name="name" placeholder="例如，周末小屋" required />
        </label>
        <label>
          我的称呼
          <input name="displayName" placeholder="家人怎么称呼你" required />
        </label>
        <button className="primary">创建家庭</button>
      </form>
    </details>
  );
}
