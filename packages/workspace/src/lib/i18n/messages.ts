import type { resources } from "@dayweave/i18n";

export { resources, type Message } from "@dayweave/i18n";

declare module "i18next" {
  interface CustomTypeOptions {
    resources: typeof resources.zh;
    strictKeyChecks: true;
  }
}
