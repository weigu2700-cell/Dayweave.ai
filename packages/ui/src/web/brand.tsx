import { brand } from "../index";

export function Brand() {
  return (
    <strong className="brand">
      {brand.name}<span style={{ color: brand.accent }}>{brand.suffix}</span>
    </strong>
  );
}
