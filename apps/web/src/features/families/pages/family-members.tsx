"use client";

import { Members } from "@/features/members/components/members";
import { Workspace } from "../workspace/workspace";

export function FamilyMembers() {
  return <Workspace withMembers>{(props) => <Members {...props} />}</Workspace>;
}
