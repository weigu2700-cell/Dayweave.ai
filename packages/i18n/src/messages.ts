import en from "./en.json" with { type: "json" };
import zh from "./zh.json" with { type: "json" };

export type Message = keyof typeof zh;
export const resources = {
  zh: { translation: zh },
  en: { translation: en satisfies Record<Message, string> },
};
