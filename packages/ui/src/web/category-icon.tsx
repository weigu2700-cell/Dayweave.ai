import { categoryColors } from "../index";
import "./category-icon.css";

type Props = { category: keyof typeof categoryColors; size?: number };

export function CategoryIcon({ category, size = 19 }: Props) {
  return (
    <span aria-hidden data-category-icon={category}
      style={{ width: size, height: size, backgroundColor: categoryColors[category] }} />
  );
}
