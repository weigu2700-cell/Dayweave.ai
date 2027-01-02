import type { CheckedNavigation } from "@dayweave/workspace/navigation";

export { default as Link } from "next/link";
export { redirect, useParams, usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";

export type NavigationAdapter = CheckedNavigation<typeof import("./navigation")>;
