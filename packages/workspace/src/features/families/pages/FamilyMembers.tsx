"use client";

import { Members } from "@/features/members";
import { Workspace } from "../components/workspace";

export function FamilyMembers() {
  return <Workspace withMembers>{(props) => <Members {...props} />}</Workspace>;
}
