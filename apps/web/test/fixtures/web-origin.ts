// 每个测试进程只向本次启动的 Next.js 实例转发请求。
export function webOrigin() {
  const port = process.env.STACK_WEB_PORT;

  if (!port || !/^\d+$/.test(port)) {
    throw new Error("未获取本次测试的 Next.js 端口");
  }

  return "http://127.0.0.1:" + port;
}
