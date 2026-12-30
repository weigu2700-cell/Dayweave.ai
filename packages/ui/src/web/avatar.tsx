import { avatarInitial } from "../index";

type AvatarProps = {
  name: string;
  size?: number;
  background?: string;
  className?: string;
  decorative?: boolean;
};

export function Avatar({
  name,
  size = 24,
  background,
  className = "bg-blue-100 text-xs text-blue-800 ring-1 ring-white",
  decorative,
}: AvatarProps) {
  return (
    <span
      aria-hidden={decorative}
      title={decorative ? undefined : name}
      className={`inline-grid shrink-0 place-items-center rounded-full ${className}`}
      style={{ width: size, height: size, background }}
    >
      {!background && avatarInitial(name)}
    </span>
  );
}
