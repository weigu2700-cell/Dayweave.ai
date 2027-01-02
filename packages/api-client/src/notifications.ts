import type { FamilyId } from "@dayweave/contracts/identifiers";
import { notificationPageSchema, notificationReadSchema } from "@dayweave/contracts/notifications";
import type { ApiRequest } from "./client.ts";

export function createNotificationApi(request: ApiRequest, token: string, familyId: FamilyId) {
  const path = `families/${familyId}/notifications`;

  return {
    list(unread: boolean, cursor?: string, signal?: AbortSignal) {
      const filter = unread ? "unread" : "all";
      const query = `?filter=${filter}&include=assignments` + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");
      return request(path + query, { token, signal, schema: notificationPageSchema });
    },

    read(id: string) {
      return request(`${path}/${id}/read`, { token, method: "PATCH", schema: notificationReadSchema });
    },
  };
}
