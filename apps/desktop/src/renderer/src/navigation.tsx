import type { CheckedNavigation } from "@dayweave/workspace/navigation";

import { useSyncExternalStore, type ComponentProps } from "react";

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

function pathname() {
  return location.hash.slice(1).split("?")[0].replace(/\/+$/, "") || "/";
}

export function usePathname() {
  return useSyncExternalStore(subscribe, pathname);
}

export function useSelectedLayoutSegment() {
  return usePathname().split("/")[1] || null;
}

type Params = { familyId?: string };

export function useParams<T extends Params = Params>(): Pick<Params, keyof T & keyof Params> {
  const [, segment, id] = usePathname().split("/");
  const params: Params = segment === "families" && id ? { familyId: id } : {};
  return params;
}

const router = {
  replace(path: string) {
    location.replace("#" + path);
  },
};

export function useRouter() {
  return router;
}

export function Link({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return <a {...props} href={"#" + href} />;
}

export default Link;

// 共享页面在渲染中可直接中断当前路由，实际导航等到边界提交后再执行。
export class Redirect {
  constructor(readonly path: string) {}
}

export function redirect(path: string): never {
  throw new Redirect(path);
}

export type NavigationAdapter = CheckedNavigation<typeof import("./navigation")>;
