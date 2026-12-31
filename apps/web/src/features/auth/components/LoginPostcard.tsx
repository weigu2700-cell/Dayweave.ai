import { Check } from "lucide-react";
import { useText } from "@/lib/i18n/language";

export function LoginPostcard() {
  const { t } = useText();
  const items = [t("picnicFruit"), t("picnicChair"), t("picnicKite")];

  return (
    <aside
      aria-hidden
      className="pointer-events-none m-4 ml-0 hidden select-none place-items-center rounded-3xl bg-[#edf3ff]
        bg-[radial-gradient(#ceddf8_0.8px,transparent_0.8px)] bg-size-[20px_20px] lg:grid"
    >
      <div className="relative w-[68%] max-w-[28rem] rotate-3 rounded-2xl bg-white p-3.5
        shadow-[0_24px_54px_-18px_#36557942,0_4px_8px_#3655790f]">
        <div className="absolute -top-3 left-1/2 h-8 w-32 -translate-x-1/2 -rotate-6 bg-[#f8dc8d]/80" />
        <div className="aspect-[2.4] rounded-lg bg-[url(/desk/cover.webp)] bg-cover bg-center" />
        <div className="px-4 pt-6 pb-4">
          <p className="font-display text-2xl font-semibold">{t("picnicTitle")}</p>
          <ul className="mt-4 divide-y divide-slate-100 text-slate-700">
            {items.map((item, index) => (
              <li key={item} className="flex items-center gap-3 py-3">
                {index === 0 ? (
                  <Check size={19} className="rounded-md bg-[#366bea] p-0.5 text-white" strokeWidth={3} />
                ) : (
                  <span className="size-[19px] rounded-md border-[1.5px] border-slate-300" />
                )}
                <span className={index === 0 ? "text-slate-500 line-through" : ""}>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
