import { CircleCheck, CircleDashed, Clock, FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const STATUS = {
  live: { label: "Live", tone: "positive", icon: CircleCheck },
  research_in_progress: { label: "Research in progress", tone: "info", icon: FlaskConical },
  in_development: { label: "In development", tone: "neutral", icon: Clock },
  planned: { label: "Private beta planned", tone: "outline", icon: CircleDashed },
} as const;

export type ProductStatus = keyof typeof STATUS;

/** Honest availability label for product capabilities shown on public pages. */
export function StatusTag({ status }: { status: ProductStatus }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <Badge tone={s.tone}>
      <Icon aria-hidden />
      {s.label}
    </Badge>
  );
}
