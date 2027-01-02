import { WorkspaceRoot } from "@dayweave/workspace";
import type { Metadata } from "next";
import { SessionRoot } from "../SessionRoot";
import "@dayweave/workspace/styles.css";

export const metadata: Metadata = {
  title: "DayWeave.ai",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>
        <WorkspaceRoot>
          <SessionRoot>{children}</SessionRoot>
        </WorkspaceRoot>
      </body>
    </html>
  );
}
