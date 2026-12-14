export default function Home() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-slate-50 text-slate-950">
      <h1 className="text-4xl font-semibold tracking-tight">DayWeave.ai</h1>
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <span
          aria-hidden="true"
          className="size-2 rounded-full bg-emerald-600"
        />
        Web 工程已启动
      </p>
    </main>
  );
}
