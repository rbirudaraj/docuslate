import {
  Ban,
  CheckCircle2,
  Clock3,
  FilePenLine,
  type LucideIcon,
} from "lucide-react";
import type { Envelope, EnvelopeStatus } from "../types";
import { cx, statusLabel, statusTone } from "../utils";

const ICONS: Record<EnvelopeStatus, LucideIcon> = {
  draft: FilePenLine,
  awaiting: Clock3,
  completed: CheckCircle2,
  declined: Ban,
  voided: Ban,
};

export function StatusBadge({
  envelope,
  label,
  className,
}: {
  envelope?: Envelope;
  label?: string;
  className?: string;
}) {
  const status = envelope?.status ?? "draft";
  const Icon = ICONS[status];
  return (
    <span className={cx("status-badge", `tone-${statusTone(status)}`, className)}>
      <Icon size={13} strokeWidth={2.2} aria-hidden="true" />
      {label ?? (envelope ? statusLabel(envelope) : status)}
    </span>
  );
}
