import { createProfileApi } from "@dayweave/api-client/profile";
import { request } from "./client.ts";

export const { fetchProfile, saveProfile } = createProfileApi(request);
