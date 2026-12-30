"use client";

import { TaskBoard } from "../desk/task-board";
import { Workspace } from "../workspace/workspace";

export function FamilyOverview() {
  return (
    <Workspace withMembers desk>
      {(props) => <TaskBoard key={props.family.memberId} {...props} />}
    </Workspace>
  );
}
