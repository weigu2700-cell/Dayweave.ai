import { redirect } from "next/navigation";
import { routes } from "@dayweave/workspace/routes";

export default function Home() {
  redirect(routes.families);
}
