import { Origami } from "lucide-react";

export function AgentIcon({ size = 17, className }: { size?: number; className?: string }) {
  return (
    <Origami
      aria-hidden
      size={size}
      className={className}
      strokeWidth={2.1}
      fill="currentColor"
      fillOpacity={0.14}
    />
  );
}
