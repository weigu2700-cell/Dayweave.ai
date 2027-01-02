import en from "./en.json";
import zh from "./zh.json";

export type Message = keyof typeof zh;
export const resources = {
  zh: { translation: zh },
  en: { translation: en satisfies Record<Message, string> },
};

declare module "i18next" {
  interface CustomTypeOptions {
    resources: typeof resources.zh;
    strictKeyChecks: true;
  }
}
