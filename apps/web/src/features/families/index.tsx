"use client";

import { TaskBoard } from "./components/TaskBoard";
import { Workspace } from "./components/Workspace";

export function FamilyOverview() {
  return (
    <Workspace withMembers desk>
      {(props) => <TaskBoard key={props.family.memberId} {...props} />}
    </Workspace>
  );
}
