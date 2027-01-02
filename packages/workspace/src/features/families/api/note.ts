import type { FamilyNote } from "@dayweave/contracts";
import { createNoteApi } from "@dayweave/api-client/note";
import { request } from "@/lib/api/client";

export const noteApi = createNoteApi.bind(null, request);
export type SyncNote = { transfer: ReturnType<typeof noteApi>; latest?: FamilyNote };
