import {
  Briefcase,
  FilePlus2,
  Gavel,
  Globe,
  GraduationCap,
  Handshake,
  Lock,
  Megaphone,
  Package,
  Sprout,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import type { TemplateId } from "../types";

const GLYPHS: Record<TemplateId, LucideIcon> = {
  nda: Lock,
  "founders-vesting": Sprout,
  advisor: Handshake,
  contractor: Briefcase,
  "offer-letter": UserPlus,
  "website-sale": Globe,
  "high-ticket-coaching": GraduationCap,
  "auction-property": Gavel,
  "influencer-brand-deal": Megaphone,
  "digital-resale-license": Package,
  custom: FilePlus2,
};

export function TemplateGlyph({
  id,
  size = 22,
  strokeWidth = 1.9,
}: {
  id: TemplateId;
  size?: number;
  strokeWidth?: number;
}) {
  const Icon = GLYPHS[id];
  return <Icon size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
