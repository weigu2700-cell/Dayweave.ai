// 桌面来源由构建器注入，页面参数不能改变凭据接收端。
declare const __DAYWEAVE_DESKTOP_ORIGIN__: string;
const desktop = typeof __DAYWEAVE_DESKTOP_ORIGIN__ !== "undefined";
export const localOrigin = desktop ? __DAYWEAVE_DESKTOP_ORIGIN__ : "http://localhost:3000";
export const localApi = desktop ? "dayweave://app/api/" : "http://127.0.0.1:4000/api/";
