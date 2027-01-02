import { profileSchema, type ProfileUpdate } from "@dayweave/contracts/auth";
import { request } from "./client";

export function fetchProfile(token: string, signal: AbortSignal) {
  return request("auth/profile", { token, signal, schema: profileSchema });
}

export function saveProfile(token: string, body: ProfileUpdate, signal: AbortSignal) {
  return request("auth/profile", { method: "PATCH", token, body, signal, schema: profileSchema });
}
