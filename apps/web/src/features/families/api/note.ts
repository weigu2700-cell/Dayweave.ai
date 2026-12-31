import { needsFamilyAccessCheck } from "./access";
import { familyNoteSchema, type FamilyNote, type FamilyNoteUpdate } from "@dayweave/contracts";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import { ApiError, request } from "@/lib/http/client";

export function noteApi(token: string, familyId: FamilyId, denied?: (error: ApiError) => Promise<void>) {
  const path = `families/${familyId}/note`;

  async function transfer(update?: FamilyNoteUpdate) {
    try {
      return await request(path, {
        token,
        method: update ? "PATCH" : "GET",
        body: update,
        schema: familyNoteSchema,
      });
    } catch (error) {
      if (needsFamilyAccessCheck(error)) {
        await denied?.(error);
      }

      throw error;
    }
  }

  return async (update?: FamilyNoteUpdate) => {
    try {
      return { note: await transfer(update), conflict: false };
    } catch (error) {
      if (update && error instanceof ApiError && error.status === 409) {
        return { note: await transfer(), conflict: true };
      }

      throw error;
    }
  };
}

export type SyncNote = { transfer: ReturnType<typeof noteApi>; latest?: FamilyNote };
