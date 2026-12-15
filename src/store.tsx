import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { TEMPLATE_MAP } from "./templates";
import type { AuditEvent, Envelope, Signer } from "./types";
import { dateDaysAgoISO, initFields, isoDaysAgo, uid } from "./utils";

const STORAGE_KEY = "docuslate.v1";

function makeSigner(
  templateId: keyof typeof TEMPLATE_MAP,
  index: number,
  name: string,
  email: string,
  status: Signer["status"],
  signedAt?: string,
): Signer {
  const role = TEMPLATE_MAP[templateId].signerRoles[index];
  const signer: Signer = {
    id: uid("sig"),
    roleKey: role.key,
    roleLabel: role.label,
    capacity: role.capacity,
    name,
    email,
    status,
  };
  if (status === "signed" && signedAt) {
    signer.signedAt = signedAt;
    signer.signature = { type: "type", value: name, font: "caveat", signedAt };
  }
  return signer;
}

function buildSeedEnvelopes(): Envelope[] {
  const now = Date.now();
  const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();

  // 1. A completed founders vesting agreement.
  const vestingSigners: Signer[] = [
    makeSigner("founders-vesting", 0, "Maya Chen", "maya@lumen.systems", "signed", daysAgo(34)),
    makeSigner("founders-vesting", 1, "Alex Rivera", "alex@lumen.systems", "signed", daysAgo(33)),
  ];
  const vestingAudit: AuditEvent[] = [
    {
      id: uid("evt"),
      at: daysAgo(38),
      type: "created",
      actor: "You",
      detail: "Created from the Founders Vesting Agreement template.",
    },
    {
      id: uid("evt"),
      at: daysAgo(38),
      type: "sent",
      actor: "You",
      detail: "Shared a signing link with Maya Chen.",
    },
    {
      id: uid("evt"),
      at: daysAgo(35),
      type: "viewed",
      actor: "Maya Chen",
      detail: "Opened the signing room.",
      signerId: vestingSigners[0].id,
    },
    {
      id: uid("evt"),
      at: daysAgo(34),
      type: "signed",
      actor: "Maya Chen",
      detail: "Signed electronically as Authorized signatory, Company.",
      signerId: vestingSigners[0].id,
    },
    {
      id: uid("evt"),
      at: daysAgo(34),
      type: "viewed",
      actor: "Alex Rivera",
      detail: "Opened the signing room.",
      signerId: vestingSigners[1].id,
    },
    {
      id: uid("evt"),
      at: daysAgo(33),
      type: "signed",
      actor: "Alex Rivera",
      detail: "Signed electronically as Founder.",
      signerId: vestingSigners[1].id,
    },
    {
      id: uid("evt"),
      at: daysAgo(33),
      type: "completed",
      actor: "DocuSlate",
      detail: "All parties signed. The agreement is complete.",
    },
  ];
  const vesting: Envelope = {
    id: uid("env"),
    templateId: "founders-vesting",
    title: "Founders Vesting Agreement — Lumen Systems",
    status: "completed",
    fields: {
      companyName: "Lumen Systems, Inc.",
      companyState: "Delaware",
      founderName: "Alex Rivera",
      shares: "4,000,000",
      vestingStartDate: dateDaysAgoISO(430),
      totalVestingYears: "4",
      cliffMonths: "12",
      acceleration: "Double trigger",
      governingState: "Delaware",
    },
    signers: vestingSigners,
    message:
      "Alex — here is the vesting agreement we discussed. Please review and sign when you have a moment.",
    createdAt: daysAgo(38),
    sentAt: daysAgo(38),
    updatedAt: daysAgo(33),
    completedAt: daysAgo(33),
    audit: vestingAudit,
  };

  // 2. An NDA waiting on the second signer.
  const ndaSigners: Signer[] = [
    makeSigner("nda", 0, "Maya Chen", "maya@lumen.systems", "signed", daysAgo(2)),
    makeSigner("nda", 1, "Alex Rivera", "alex@northstarlabs.co", "pending"),
  ];
  const ndaAudit: AuditEvent[] = [
    {
      id: uid("evt"),
      at: daysAgo(4),
      type: "created",
      actor: "You",
      detail: "Created from the Mutual NDA template.",
    },
    {
      id: uid("evt"),
      at: daysAgo(4),
      type: "sent",
      actor: "You",
      detail: "Shared a signing link with Maya Chen.",
    },
    {
      id: uid("evt"),
      at: daysAgo(3),
      type: "viewed",
      actor: "Maya Chen",
      detail: "Opened the signing room.",
      signerId: ndaSigners[0].id,
    },
    {
      id: uid("evt"),
      at: daysAgo(2),
      type: "signed",
      actor: "Maya Chen",
      detail: "Signed electronically as Authorized signatory, Company.",
      signerId: ndaSigners[0].id,
    },
  ];
  const nda: Envelope = {
    id: uid("env"),
    templateId: "nda",
    title: "Mutual NDA — Northstar Labs",
    status: "awaiting",
    fields: {
      companyName: "Lumen Systems, Inc.",
      counterpartyName: "Northstar Labs, LLC",
      companyAddress: "2261 Market St #4410, San Francisco, CA 94114",
      counterpartyAddress: "1401 Congress Ave, Austin, TX 78701",
      purpose: "evaluating a potential commercial partnership",
      effectiveDate: dateDaysAgoISO(3),
      termYears: "3",
      governingState: "Delaware",
    },
    signers: ndaSigners,
    message:
      "Hi Alex — before our call next week, please sign this mutual NDA so we can share diligence materials.",
    createdAt: daysAgo(4),
    sentAt: daysAgo(4),
    updatedAt: daysAgo(2),
    audit: ndaAudit,
  };

  // 3. A contractor agreement waiting for the first signature.
  const contractorSigners: Signer[] = [
    makeSigner("contractor", 0, "Maya Chen", "maya@lumen.systems", "pending"),
    makeSigner("contractor", 1, "Noah Williams", "noah@studiofern.co", "pending"),
  ];
  const contractor: Envelope = {
    id: uid("env"),
    templateId: "contractor",
    title: "Independent Contractor Agreement — Studio Fern",
    status: "awaiting",
    fields: {
      companyName: "Lumen Systems, Inc.",
      companyState: "Delaware",
      contractorName: "Studio Fern LLC",
      contractorAddress: "88 Pine St, Portland, OR 97204",
      services: "Brand identity design, including logo, color system, and usage guide",
      startDate: dateDaysAgoISO(0),
      endDate: "",
      fee: "$5,000 per month",
      paymentTerms: "Net 15",
      governingState: "Delaware",
    },
    signers: contractorSigners,
    message: "Noah — excited to work together. Please review the scope and sign when ready.",
    createdAt: daysAgo(1),
    sentAt: isoDaysAgo(1, 16, 20),
    updatedAt: isoDaysAgo(1, 16, 20),
    audit: [
      {
        id: uid("evt"),
        at: isoDaysAgo(1, 15, 55),
        type: "created",
        actor: "You",
        detail: "Created from the Independent Contractor Agreement template.",
      },
      {
        id: uid("evt"),
        at: isoDaysAgo(1, 16, 20),
        type: "sent",
        actor: "You",
        detail: "Shared a signing link with Maya Chen.",
      },
    ],
  };

  // 4. A draft advisor agreement.
  const advisorSigners: Signer[] = [
    makeSigner("advisor", 0, "Maya Chen", "maya@lumen.systems", "pending"),
    makeSigner("advisor", 1, "Priya Shah", "priya@example.com", "pending"),
  ];
  const advisor: Envelope = {
    id: uid("env"),
    templateId: "advisor",
    title: "Advisor Agreement — Priya Shah",
    status: "draft",
    fields: initFields(TEMPLATE_MAP.advisor, {
      companyName: "Lumen Systems, Inc.",
      companyState: "Delaware",
      advisorName: "Priya Shah",
      advisorAddress: "500 Howard St, San Francisco, CA 94105",
      services:
        "product strategy, go-to-market advice, and introductions to prospective customers and investors",
      advisoryStartDate: dateDaysAgoISO(0),
      advisoryTermMonths: "12",
      equityPercent: "0.50",
      vestingMonths: "24",
      cliffMonths: "6",
      cashFee: "None",
      governingState: "Delaware",
    }),
    signers: advisorSigners,
    message: "",
    createdAt: isoDaysAgo(1, 11, 10),
    updatedAt: isoDaysAgo(1, 11, 40),
    audit: [
      {
        id: uid("evt"),
        at: isoDaysAgo(1, 11, 10),
        type: "created",
        actor: "You",
        detail: "Draft created from the Startup Advisor Agreement template.",
      },
    ],
  };

  return [nda, contractor, vesting, advisor];
}

function loadEnvelopes(): Envelope[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed as Envelope[];
    }
  } catch {
    // Fall through and seed the workspace.
  }
  return buildSeedEnvelopes();
}

interface StoreValue {
  envelopes: Envelope[];
  upsertEnvelope: (envelope: Envelope) => void;
  removeEnvelope: (id: string) => void;
  resetDemo: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [envelopes, setEnvelopes] = useState<Envelope[]>(loadEnvelopes);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelopes));
    } catch {
      // Storage can be full or blocked. The app still works for this session.
    }
  }, [envelopes]);

  const upsertEnvelope = useCallback((envelope: Envelope) => {
    setEnvelopes((current) => {
      const index = current.findIndex((item) => item.id === envelope.id);
      if (index === -1) return [envelope, ...current];
      const next = [...current];
      next[index] = envelope;
      return next;
    });
  }, []);

  const removeEnvelope = useCallback((id: string) => {
    setEnvelopes((current) => current.filter((item) => item.id !== id));
  }, []);

  const resetDemo = useCallback(() => {
    setEnvelopes(buildSeedEnvelopes());
  }, []);

  const value = useMemo(
    () => ({ envelopes, upsertEnvelope, removeEnvelope, resetDemo }),
    [envelopes, upsertEnvelope, removeEnvelope, resetDemo],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useAppStore(): StoreValue {
  const context = useContext(StoreContext);
  if (!context) throw new Error("useAppStore must be used inside StoreProvider");
  return context;
}
