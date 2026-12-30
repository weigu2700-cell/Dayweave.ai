import { avatarInitial } from "../index";

type AvatarProps = {
  name: string;
  size?: number;
  background?: string;
};

export function Avatar({ name, size = 24, background }: AvatarProps) {
  return (
    <span
      title={name}
      className="inline-grid shrink-0 place-items-center rounded-full bg-blue-100 text-xs text-blue-800 ring-1 ring-white"
      style={{ width: size, height: size, background }}
    >
      {!background && avatarInitial(name)}
    </span>
  );
}
