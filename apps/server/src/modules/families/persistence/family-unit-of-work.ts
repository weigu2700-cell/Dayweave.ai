import type { NotificationsRepository } from '../notifications/notifications.repository.js';
import type {
  FamilyInvitationSummary,
  FamilyMemberSummary,
  FamilyNote,
  FamilyNoteUpdate,
  FamilyRole,
  FamilyTask,
  CreateTaskRequest,
  TaskAssignment,
  TaskHandoff,
  TaskTrashChange,
  WeeklyTimeChange,
  TrashedTask,
  TaskChange as TaskPatch,
  FamilySummary,
} from '@dayweave/contracts';
import type { CreatePoll } from '@dayweave/contracts/polls';
import type {
  FamilyId,
  InvitationId,
  MemberId,
  UserId,
} from '@dayweave/contracts/identifiers';

export interface UsersRepository {
  findActiveForShare(userId: UserId): Promise<{ id: UserId } | undefined>;
}

export interface FamiliesRepository {
  create(name: string): Promise<{ id: FamilyId }>;
  addOwner(owner: {
    familyId: FamilyId;
    userId: UserId;
    displayName: string;
  }): Promise<{ id: MemberId }>;
  findForActiveUser(
    userId: UserId,
    familyId?: FamilyId,
  ): Promise<FamilySummary[] | null>;
}

export interface FamilyMembersRepository {
  findForShare(
    userId: UserId,
    familyId: FamilyId,
  ): Promise<{ memberId: MemberId; role: FamilyRole } | undefined>;
  addUnlinkedMember(
    familyId: FamilyId,
    displayName: string,
  ): Promise<FamilyMemberSummary>;
  join(
    familyId: FamilyId,
    userId: UserId,
    displayName: string,
  ): Promise<MemberId | undefined>;
  lockForUpdate(
    userId: UserId,
    familyId: FamilyId,
    memberIds: MemberId[],
  ): Promise<{
    actor: FamilyMemberSummary | undefined;
    members: Map<MemberId, FamilyMemberSummary>;
  }>;
  updateDisplayName(
    familyId: FamilyId,
    memberId: MemberId,
    displayName: string,
  ): Promise<FamilyMemberSummary>;
  markRemoved(familyId: FamilyId, memberId: MemberId): Promise<void>;
  listForActiveUser(
    userId: UserId,
    familyId: FamilyId,
  ): Promise<FamilyMemberSummary[] | null>;
}

export interface FamilyInvitationsRepository {
  create(values: {
    familyId: FamilyId;
    createdByMemberId: MemberId;
    tokenHash: string;
  }): Promise<FamilyInvitationSummary>;
  lockActive(
    tokenHash: string,
  ): Promise<{ id: InvitationId; familyId: FamilyId } | undefined>;
  accept(
    invitationId: InvitationId,
    userId: UserId,
    memberId: MemberId,
  ): Promise<boolean>;
  listActive(familyId: FamilyId): Promise<FamilyInvitationSummary[]>;
  revoke(familyId: FamilyId, invitationId: InvitationId): Promise<boolean>;
}

export type TaskChange = TaskPatch | TaskAssignment;

export interface FamilyTasksRepository {
  lockForHandoff(familyId: FamilyId, taskId: string): Promise<FamilyTask | undefined>;
  setHandoff(
    familyId: FamilyId,
    task: FamilyTask,
    change: TaskHandoff,
  ): Promise<FamilyTask>;
  trash(familyId: FamilyId, memberId: MemberId): Promise<TrashedTask[]>;
  move(
    familyId: FamilyId,
    memberId: MemberId,
    taskId: string,
    change: TaskTrashChange,
  ): Promise<FamilyTask | 'conflict' | undefined>;
  list(familyId: FamilyId): Promise<FamilyTask[]>;
  create(familyId: FamilyId, draft: CreateTaskRequest, user: UserId, actor: MemberId): Promise<FamilyTask | FamilyTask[] | undefined>;
  replay(familyId: FamilyId, draft: CreateTaskRequest, user: UserId): Promise<FamilyTask | FamilyTask[] | undefined>;
  setWeeklyTime(familyId: FamilyId, changes: WeeklyTimeChange): Promise<FamilyTask[] | undefined>;
  setStep(
    familyId: FamilyId,
    taskId: string,
    stepId: string,
    done: boolean,
  ): Promise<FamilyTask | undefined>;
  update(
    familyId: FamilyId,
    taskId: string,
    change: TaskChange,
    actor: MemberId,
  ): Promise<FamilyTask | 'conflict' | 'invalid-steps' | undefined>;
}

export interface FamilyNotesRepository {
  read(familyId: FamilyId): Promise<FamilyNote>;
  save(
    familyId: FamilyId,
    editor: MemberId,
    update: FamilyNoteUpdate,
  ): Promise<FamilyNote | undefined>;
}

export type StoredPoll = CreatePoll & {
  creatorId: MemberId;
  votes: Record<string, string>;
  closed: boolean;
  scheduledTaskId: string | null;
};

export interface FamilyPollsRepository {
  list(familyId: FamilyId): Promise<StoredPoll[]>;
  create(familyId: FamilyId, creatorId: MemberId, draft: CreatePoll): Promise<StoredPoll | undefined>;
  lock(familyId: FamilyId, pollId: string): Promise<StoredPoll | undefined>;
  save(familyId: FamilyId, poll: StoredPoll): Promise<StoredPoll>;
}

export interface FamilyTransaction {
  readonly polls: FamilyPollsRepository;
  readonly notifications: Pick<NotificationsRepository, 'list' | 'read'>;
  readonly notes: FamilyNotesRepository;
  readonly tasks: FamilyTasksRepository;
  readonly users: UsersRepository;
  readonly families: FamiliesRepository;
  readonly members: FamilyMembersRepository;
  readonly invitations: FamilyInvitationsRepository;
}

export abstract class FamilyUnitOfWork {
  // 事务外只开放无需加锁的查询。
  abstract readonly families: Pick<FamiliesRepository, 'findForActiveUser'>;
  abstract readonly members: Pick<FamilyMembersRepository, 'listForActiveUser'>;

  abstract transaction<T>(
    run: (repos: FamilyTransaction) => Promise<T>,
  ): Promise<T>;
}
