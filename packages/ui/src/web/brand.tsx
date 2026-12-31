import { brand } from "../index";

export function WeaveMark() {
  return (
    <svg aria-hidden width="26" height="26" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="3.3">
      {[0, 90, 180, 270].map((angle) => (
        <path key={angle} d="M17 17C-4 18 2 2 10 3c7 1 8 10 8 15" transform={`rotate(${angle} 18 18)`} />
      ))}
    </svg>
  );
}

export function Brand() {
  return (
    <strong className="inline-flex items-center gap-2 text-xl font-bold tracking-tight text-[#3970f5]">
      <WeaveMark />
      <span><span className="text-slate-900">{brand.name}</span>{brand.suffix}</span>
    </strong>
  );
}
