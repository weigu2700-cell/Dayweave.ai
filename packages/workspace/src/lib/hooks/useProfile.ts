import { profileSchema, type Profile, type ProfileUpdate } from "@dayweave/contracts/auth";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "../api/client";
import { fetchProfile, saveProfile } from "../api/profile";
import { usePageActivity } from "./usePageActivity";

const sample: Profile = {
  email: "lin@example.test", nickname: "小林", avatarColor: "indigo", theme: "system",
  language: null, calendarView: "week", accent: "indigo", reduceMotion: false, version: 1,
};
const demoKey = "dayweave.demo.profile";

function preview() {
  try {
    return profileSchema.safeParse(JSON.parse(localStorage.getItem(demoKey) ?? "null")).data ?? sample;
  } catch {
    return sample;
  }
}

type Changes = Partial<Omit<ProfileUpdate, "version">>;
type Status = "loading" | "ready" | "saving" | "failed" | "conflict";

export function useProfile(token: string | undefined, expire: () => void) {
  const [profile, show] = useState(() => token ? undefined : preview());
  const [status, setStatus] = useState<Status>(token ? "loading" : "ready");
  const saved = useRef(profile);
  const edits = useRef<Changes>({});
  const saving = useRef(false);
  const reloading = useRef(false);
  const lifecycle = useRef(new AbortController());
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    lifecycle.current = controller;

    return () => {
      controller.abort();
      window.clearTimeout(timer.current);
    };
  }, []);

  function failure(error: unknown) {
    if (error instanceof ApiError && error.status === 401) {
      expire();
      return;
    }

    setStatus(error instanceof ApiError && error.status === 409 ? "conflict" : "failed");
  }

  async function refresh(discard = false) {
    if (!token || reloading.current || saving.current || (!discard && Object.keys(edits.current).length)) {
      return;
    }

    const { signal } = lifecycle.current;
    reloading.current = discard;

    try {
      const next = await fetchProfile(token, signal);

      if (signal.aborted || saving.current || (!discard && Object.keys(edits.current).length) ||
          (saved.current && next.version < saved.current.version)) {
        return;
      }

      if (discard) {
        edits.current = {};
      }

      saved.current = next;
      show(next);
      setStatus("ready");
    } catch (error) {
      if (!signal.aborted && (!saved.current || (error instanceof ApiError && error.status === 401))) {
        failure(error);
      } else if (!signal.aborted && discard) {
        setStatus("conflict");
      }
    } finally {
      if (discard) {
        reloading.current = false;
      }
    }
  }

  usePageActivity(() => {
    if (!document.hidden) {
      void refresh();
    }
  }, { initialAndPageShow: true, visibleIntervalMs: 30000 });

  function cancelDelay() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }

  async function flush() {
    if (saving.current || !saved.current || !Object.keys(edits.current).length) {
      return;
    }

    saving.current = true;
    setStatus("saving");
    const { signal } = lifecycle.current;
    const { email, ...base } = saved.current;
    const changes = edits.current;
    edits.current = {};

    try {
      const body = { ...base, ...changes, nickname: changes.nickname?.trim() ?? base.nickname };
      const next = token ? await saveProfile(token, body, signal) : { ...body, email, version: base.version + 1 };

      if (!token) {
        localStorage.setItem(demoKey, JSON.stringify(next));
      }

      if (!signal.aborted) {
        saved.current = next;
        show({ ...next, ...edits.current });
        setStatus(Object.keys(edits.current).length ? "saving" : "ready");
      }
    } catch (error) {
      cancelDelay();
      edits.current = { ...changes, ...edits.current };

      if (!signal.aborted) {
        failure(error);
      }

      return;
    } finally {
      saving.current = false;
    }

    // 写入期间的操作基于刚返回的版本继续提交，不能覆盖后输入的字段。
    if (!signal.aborted && timer.current === undefined && Object.keys(edits.current).length) {
      void flush();
    }
  }

  function change(patch: Changes) {
    if (!saved.current || reloading.current || status === "conflict") {
      return;
    }

    edits.current = { ...edits.current, ...patch };
    show((current) => current && { ...current, ...patch });
    setStatus("saving");
    cancelDelay();

    if (patch.nickname !== undefined) {
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        void flush();
      }, 450);
    } else {
      void flush();
    }
  }

  return { profile, status, change, retry: () => status === "conflict" || !saved.current ? refresh(true) : flush() };
}
