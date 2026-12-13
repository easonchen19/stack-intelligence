import type { DataClass } from "@stack-intel/contracts";
import { Activity, Database, Eye, FlaskConical, TriangleAlert, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";

export const DATA_CLASS_META: Record<DataClass, { label: string; icon: LucideIcon; tone: BadgeTone }> = {
  registry_metadata: { label: "Registry metadata", icon: Database, tone: "neutral" },
  observed_public_config: { label: "Observed configuration", icon: Eye, tone: "neutral" },
  controlled_experiment: { label: "Controlled experiment", icon: FlaskConical, tone: "info" },
  external_production_telemetry: { label: "Production telemetry", icon: Activity, tone: "info" },
  synthetic_demo: { label: "Illustrative data, not measured", icon: TriangleAlert, tone: "warning" },
};

/** Labels where a number or record came from. Required wherever data is shown. */
export function DataClassBadge({ dataClass }: { dataClass: DataClass }) {
  const meta = DATA_CLASS_META[dataClass];
  const Icon = meta.icon;
  return (
    <Badge tone={meta.tone}>
      <Icon aria-hidden />
      {meta.label}
    </Badge>
  );
}
