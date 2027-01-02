import type { ComponentPropsWithoutRef, ReactNode } from "react";

type Params = { familyId?: string };
type LinkProps = Pick<ComponentPropsWithoutRef<"a">, "children" | "className" | "aria-current"> & { href: string };

export function Link(props: LinkProps): ReactNode;
export function redirect(path: string): never;
export function useParams<T extends Params = Params>(): Pick<Params, keyof T & keyof Params>;
export function usePathname(): string;
export function useRouter(): { replace(path: string): void };
export function useSelectedLayoutSegment(): string | null;

// 两端在各自的 tsconfig 下检查实际导出，不向共享包引入任何宿主实现。
export type CheckedNavigation<Adapter extends typeof import("./navigation")> = Adapter;
