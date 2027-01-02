"use client";

import { TaskBoard } from "./components/task";
import { Workspace } from "./components/workspace";

export function FamilyOverview() {
  return (
    <Workspace withMembers desk>
      {(props) => <TaskBoard key={props.family.memberId} {...props} />}
    </Workspace>
  );
}
