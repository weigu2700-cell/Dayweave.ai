import type { TFunction } from "i18next";
import type { Category } from "../types";

export function categoryLabels(t: TFunction) {
  return {
    孩子: t("kids"), 家务: t("chores"), 采购: t("shopping"), 出游: t("outings"), 其他: t("other"),
  } satisfies Record<Category, string>;
}

export function shortCategoryLabels(t: TFunction) {
  return {
    孩子: t("kidsShort"), 家务: t("choresShort"), 采购: t("shoppingShort"), 出游: t("outingsShort"), 其他: t("other"),
  } satisfies Record<Category, string>;
}

export function taskLabels(t: TFunction) {
  return {
    date: t("date"),
    time: t("time"),
    endTime: t("endTime"),
    scheduleDate: t("scheduleDate"),
    scheduleTime: t("scheduleTime"),
    category: t("category"),
    categories: shortCategoryLabels(t),
    assignee: t("assignee"),
    unassigned: t("unassigned"),
    stale: t("staleMember"),
    self: t("self"),
    memberName: (name: string) => t("memberName", { name }),
  };
}

export function stepLabels(t: TFunction, limit: number) {
  return {
    checklist: t("checklist"),
    add: t("addItem"),
    full: t("limit", { limit }),
    item: (index: number) => t("item", { index }),
    remove: (index: number) => t("removeItem", { index }),
    up: (index: number) => t("moveItemUp", { index }),
    down: (index: number) => t("moveItemDown", { index }),
  };
}
