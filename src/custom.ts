import type {
  Block,
  SignerRoleDef,
  TemplateDef,
  TemplateField,
} from "./types";

export interface CustomPalette {
  name: string;
  accent: string;
  tint: string;
  ink: string;
}

export const CUSTOM_PALETTES: CustomPalette[] = [
  { name: "Sage", accent: "#6E9F61", tint: "#E4F0DD", ink: "#213A26" },
  { name: "Coral", accent: "#F06F4F", tint: "#FBE6DD", ink: "#5C2618" },
  { name: "Indigo", accent: "#6C7FE0", tint: "#E8ECFB", ink: "#263269" },
  { name: "Amber", accent: "#D99A2B", tint: "#FBF0D8", ink: "#5B3C09" },
  { name: "Plum", accent: "#9A6BB5", tint: "#F0E6F6", ink: "#3E234D" },
  { name: "Teal", accent: "#3D9C98", tint: "#DDF3EE", ink: "#153F3D" },
];

export interface CustomBuilderState {
  name: string;
  paletteIndex: number;
  pages: Block[][];
  fields: TemplateField[];
  roles: SignerRoleDef[];
}

export function defaultCustomState(): CustomBuilderState {
  return {
    name: "Custom document",
    paletteIndex: 0,
    pages: [
      [
        { type: "title", text: "CUSTOM AGREEMENT" },
        { type: "subtitle", text: "Prepared for signature" },
        {
          type: "para",
          text: "Write the terms of your document here. Add a field in step 3, then put {{fieldKey}} in the text to show its value.",
        },
        { type: "signatures" },
      ],
    ],
    fields: [],
    roles: [
      {
        key: "party1",
        label: "Party 1",
        capacity: "Authorized signatory",
        blurb: "First signer.",
      },
    ],
  };
}

export function slugKey(
  label: string,
  prefix: string,
  existing: Iterable<string>,
): string {
  const taken = new Set(existing);
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((word, index) => (index === 0 ? word : word[0].toUpperCase() + word.slice(1)))
      .join("")
      .replace(/^[^a-zA-Z]+/, "")
      .slice(0, 28) || prefix;
  const root = /^[a-zA-Z0-9_]+$/.test(base) ? base : prefix;
  let key = root;
  let counter = 2;
  while (taken.has(key)) {
    key = `${root}${counter}`;
    counter += 1;
  }
  return key;
}

function hasBlockOfType(pages: Block[][], type: Block["type"]): boolean {
  return pages.some((page) => page.some((block) => block.type === type));
}

export function toCustomTemplate(state: CustomBuilderState): TemplateDef {
  const palette = CUSTOM_PALETTES[state.paletteIndex] ?? CUSTOM_PALETTES[0];
  const name = state.name.trim() || "Custom document";
  const pages: Block[][] = JSON.parse(JSON.stringify(state.pages)) as Block[][];
  if (pages.length === 0) {
    pages.push([]);
  }
  if (!hasBlockOfType(pages, "signatures")) {
    pages[pages.length - 1].push({ type: "signatures" });
  }
  const roles = state.roles
    .map((role, index) => ({
      key: role.key || `signer${index + 1}`,
      label: role.label.trim() || `Signer ${index + 1}`,
      capacity: role.capacity.trim() || role.label.trim() || "Signer",
      blurb: role.blurb.trim(),
    }))
    .filter(Boolean);
  return {
    id: "custom",
    name,
    shortName: name.slice(0, 40),
    category: "Custom",
    description: "A custom document built with the DocuSlate builder.",
    longDescription:
      "A custom document built with the DocuSlate builder. Edit the layout, fields, and signers in the builder.",
    accent: palette.accent,
    tint: palette.tint,
    ink: palette.ink,
    minutes: 3,
    defaultTitle: name,
    signerRoles:
      roles.length > 0
        ? roles
        : [
            {
              key: "signer1",
              label: "Signer",
              capacity: "Signer",
              blurb: "",
            },
          ],
    fields: state.fields,
    highlights: [],
    pages,
  };
}
