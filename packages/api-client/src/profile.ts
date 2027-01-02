import { profileSchema, type ProfileUpdate } from "@dayweave/contracts/auth";
import type { ApiRequest } from "./client.ts";

export function createProfileApi(request: ApiRequest) {
  function fetchProfile(token: string, signal: AbortSignal) {
    return request("auth/profile", { token, signal, schema: profileSchema });
  }

  function saveProfile(token: string, body: ProfileUpdate, signal: AbortSignal) {
    return request("auth/profile", { method: "PATCH", token, body, signal, schema: profileSchema });
  }

  return { fetchProfile, saveProfile };
}
