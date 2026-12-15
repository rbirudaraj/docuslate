import type { TemplateDef, TemplateId } from "./types";

/**
 * These are practical starting templates, not legal advice. Every document is
 * a template that the sender can edit before sharing it for signature.
 */
export const TEMPLATES: TemplateDef[] = [
  {
    id: "nda",
    name: "Mutual NDA",
    shortName: "Mutual NDA",
    category: "Confidentiality",
    description:
      "Share ideas and diligence materials safely. Both sides agree to protect each other's confidential information.",
    longDescription:
      "A balanced, two-way confidentiality agreement for early conversations with customers, partners, investors, or contractors. It covers the purpose of the disclosure, what stays confidential, standard exclusions, the protection period, and how the parties will handle disputes.",
    accent: "#6E9F61",
    tint: "#E4F0DD",
    ink: "#213A26",
    badge: "Most popular",
    featured: true,
    minutes: 2,
    defaultTitle: "Mutual NDA",
    signerRoles: [
      {
        key: "company",
        label: "Company",
        capacity: "Authorized signatory, Company",
        blurb: "Signs for your company, the first party to the NDA.",
      },
      {
        key: "counterparty",
        label: "Counterparty",
        capacity: "Authorized signatory, Counterparty",
        blurb: "Signs for the other company or person receiving information.",
      },
    ],
    fields: [
      {
        key: "companyName",
        label: "Your company",
        type: "text",
        placeholder: "Lumen Systems, Inc.",
        required: true,
      },
      {
        key: "counterpartyName",
        label: "Other party",
        type: "text",
        placeholder: "Northstar Labs, LLC",
        required: true,
      },
      {
        key: "companyAddress",
        label: "Your notice address",
        type: "text",
        placeholder: "2261 Market St #4410, San Francisco, CA 94114",
        required: true,
        wide: true,
      },
      {
        key: "counterpartyAddress",
        label: "Other party's notice address",
        type: "text",
        placeholder: "1401 Congress Ave, Austin, TX 78701",
        required: true,
        wide: true,
      },
      {
        key: "purpose",
        label: "Purpose of the disclosure",
        type: "textarea",
        placeholder: "evaluating a potential commercial partnership",
        defaultValue: "evaluating a potential business relationship",
        help: "Finish this sentence: “The Parties wish to explore …”",
        required: true,
        wide: true,
      },
      {
        key: "effectiveDate",
        label: "Effective date",
        type: "date",
        defaultValue: "today",
        required: true,
      },
      {
        key: "termYears",
        label: "Confidentiality term (years)",
        type: "number",
        defaultValue: "3",
        required: true,
      },
      {
        key: "governingState",
        label: "Governing law (state)",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
    ],
    highlights: [
      "Mutual obligations — both parties protect each other's information",
      "Clear exclusions for public, independently developed, and lawfully received information",
      "Configurable confidentiality term and governing state",
      "Signature blocks and a dated audit trail included",
    ],
    pages: [
      [
        { type: "title", text: "MUTUAL NON-DISCLOSURE AGREEMENT" },
        { type: "subtitle", text: "Confidential • For discussion purposes only" },
        {
          type: "preamble",
          text: "This Mutual Non-Disclosure Agreement (this “Agreement”) is entered into as of {{effectiveDate}} (the “Effective Date”), by and between {{companyName}}, with a notice address at {{companyAddress}} (“Company”), and {{counterpartyName}}, with a notice address at {{counterpartyAddress}} (“Counterparty”). Company and Counterparty are each a “Party” and together the “Parties.”",
        },
        { type: "heading", text: "1. Purpose" },
        {
          type: "para",
          text: "The Parties wish to explore {{purpose}} (the “Purpose”). In connection with the Purpose, each Party may disclose or receive confidential and proprietary information. Each Party agrees to protect the other Party's Confidential Information as set out in this Agreement.",
        },
        { type: "heading", text: "2. Confidential Information" },
        {
          type: "para",
          text: "“Confidential Information” means any non-public information disclosed by or on behalf of one Party (the “Disclosing Party”) to the other Party (the “Receiving Party”), whether orally, visually, in writing, electronically, or by inspection of tangible objects, that is designated as confidential or that a reasonable person would understand to be confidential given the nature of the information and the circumstances of disclosure. Confidential Information includes:",
        },
        {
          type: "list",
          items: [
            "business plans, financial statements, forecasts, customer and supplier lists, and pricing information;",
            "product designs, roadmaps, source code, technical data, know-how, and trade secrets;",
            "information about employees, founders, fundraising, and prospective transactions; and",
            "the existence and content of discussions between the Parties about the Purpose.",
          ],
        },
        {
          type: "para",
          text: "Confidential Information does not include information that: (a) is or becomes publicly available through no breach by the Receiving Party; (b) was lawfully known to the Receiving Party without a duty of confidentiality before disclosure; (c) is lawfully received from a third party without a duty of confidentiality; or (d) is independently developed by the Receiving Party without use of or reference to the Disclosing Party's Confidential Information.",
        },
      ],
      [
        { type: "heading", text: "3. Obligations of the Receiving Party" },
        {
          type: "para",
          text: "The Receiving Party will: (a) use the Disclosing Party's Confidential Information solely for the Purpose; (b) protect it using at least the same degree of care it uses for its own confidential information, and never less than reasonable care; (c) limit access to its employees, officers, directors, advisors, and agents who have a need to know and who are bound by confidentiality obligations at least as protective as this Agreement; and (d) not disclose it to any third party without the Disclosing Party's prior written consent.",
        },
        {
          type: "para",
          text: "The Receiving Party is responsible for any breach of this Agreement by its representatives. If the Receiving Party is required by law or valid legal process to disclose Confidential Information, it will, to the extent legally permitted, give the Disclosing Party prompt notice so the Disclosing Party may seek a protective order or other remedy, and will disclose only the portion legally required.",
        },
        { type: "heading", text: "4. Term and Survival" },
        {
          type: "para",
          text: "This Agreement begins on the Effective Date and continues until the Parties stop sharing information for the Purpose. The confidentiality obligations in this Agreement continue for {{termYears}} year(s) after the date each item of Confidential Information is disclosed. Trade secrets remain protected for as long as they qualify as trade secrets under applicable law.",
        },
        { type: "heading", text: "5. Return or Destruction" },
        {
          type: "para",
          text: "Upon the Disclosing Party's written request, the Receiving Party will promptly return or destroy all Confidential Information and copies in its possession or control, and confirm in writing that it has done so. The Receiving Party may keep one archival copy to the extent required by law or bona fide backup policies, provided that this Agreement continues to apply to that copy.",
        },
        { type: "heading", text: "6. No License or Obligation" },
        {
          type: "para",
          text: "Nothing in this Agreement grants either Party any license, assignment, or other right in the other Party's intellectual property. All Confidential Information remains the sole property of the Disclosing Party. Neither Party is obligated to disclose any information, enter into any further agreement, or proceed with the Purpose.",
        },
      ],
      [
        { type: "heading", text: "7. Remedies" },
        {
          type: "para",
          text: "Each Party acknowledges that unauthorized use or disclosure of Confidential Information may cause irreparable harm for which money damages would be inadequate. The Disclosing Party is entitled to seek injunctive or other equitable relief, in addition to any other remedies available at law or in equity, without the requirement of posting a bond.",
        },
        { type: "heading", text: "8. Governing Law" },
        {
          type: "para",
          text: "This Agreement is governed by the laws of the State of {{governingState}}, without regard to its conflict-of-laws principles. The Parties submit to the exclusive jurisdiction of the state and federal courts located in {{governingState}} for any dispute arising out of or relating to this Agreement.",
        },
        { type: "heading", text: "9. Miscellaneous" },
        {
          type: "para",
          text: "This Agreement is the entire agreement between the Parties about the Purpose and supersedes all prior discussions on that subject. It may be amended only by a written instrument signed by both Parties. Neither Party may assign this Agreement without the other Party's prior written consent, except to an affiliate or successor in connection with a merger or sale of substantially all assets. If any provision is held unenforceable, the remaining provisions remain in full effect. This Agreement may be signed electronically and in counterparts, each of which is an original.",
        },
        { type: "heading", text: "10. Signatures" },
        {
          type: "para",
          text: "By signing below, each Party agrees to be bound by this Agreement as of the Effective Date.",
        },
        { type: "signatures" },
      ],
    ],
  },
  {
    id: "founders-vesting",
    name: "Founders Vesting Agreement",
    shortName: "Founders Vesting",
    category: "Equity",
    description:
      "Put founder shares on a clear vesting clock, with a cliff, monthly vesting, and your choice of change-of-control acceleration.",
    longDescription:
      "A straightforward founder vesting agreement that sets out how many shares are covered, when vesting starts, the cliff, the monthly schedule after the cliff, what happens to unvested shares if a founder leaves, and whether acceleration applies in a sale. It also flags the 83(b) election deadline so founders remember to talk to their tax adviser.",
    accent: "#F06F4F",
    tint: "#FBE6DD",
    ink: "#5C2618",
    badge: "Founder essential",
    minutes: 4,
    defaultTitle: "Founders Vesting Agreement",
    signerRoles: [
      {
        key: "company",
        label: "Company",
        capacity: "Authorized signatory, Company",
        blurb: "Signs for the company issuing the shares.",
      },
      {
        key: "founder",
        label: "Founder",
        capacity: "Founder",
        blurb: "The founder whose shares are subject to vesting.",
      },
    ],
    fields: [
      {
        key: "companyName",
        label: "Company name",
        type: "text",
        placeholder: "Lumen Systems, Inc.",
        required: true,
      },
      {
        key: "companyState",
        label: "State of incorporation",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
      {
        key: "founderName",
        label: "Founder's full name",
        type: "text",
        placeholder: "Alex Rivera",
        required: true,
      },
      {
        key: "shares",
        label: "Shares subject to vesting",
        type: "text",
        placeholder: "4,000,000",
        defaultValue: "4,000,000",
        help: "The total number of Covered Shares. Enter the number only, with commas if you like.",
        required: true,
      },
      {
        key: "vestingStartDate",
        label: "Vesting commencement date",
        type: "date",
        defaultValue: "today",
        required: true,
      },
      {
        key: "totalVestingYears",
        label: "Total vesting period (years)",
        type: "number",
        defaultValue: "4",
        required: true,
      },
      {
        key: "cliffMonths",
        label: "Cliff (months)",
        type: "number",
        defaultValue: "12",
        help: "No shares vest until this cliff is reached.",
        required: true,
      },
      {
        key: "acceleration",
        label: "Acceleration on a sale",
        type: "select",
        defaultValue: "double",
        options: [
          "None",
          "Single trigger",
          "Double trigger",
        ],
        help: "Single trigger vests at closing. Double trigger vests if the founder is also let go without cause (or resigns for good reason) within 12 months after closing.",
        required: true,
        wide: true,
      },
      {
        key: "governingState",
        label: "Governing law (state)",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
    ],
    highlights: [
      "Automatic vesting table calculated from the cliff and total term",
      "Repurchase right over unvested shares when service ends",
      "Choose no acceleration, single trigger, or double trigger",
      "83(b) election reminder with a 30-day deadline",
    ],
    pages: [
      [
        { type: "title", text: "FOUNDERS VESTING AGREEMENT" },
        { type: "subtitle", text: "Founder shares • Vesting • Transfer restrictions" },
        {
          type: "preamble",
          text: "This Founders Vesting Agreement (this “Agreement”) is made and entered into as of {{vestingStartDate}} (the “Effective Date”), by and between {{companyName}}, a {{companyState}} corporation (the “Company”), and {{founderName}} (“Founder”). The Company and Founder are each a “Party” and together the “Parties.”",
        },
        { type: "heading", text: "Recitals" },
        {
          type: "para",
          text: "Founder is a founder, officer, director, employee, or consultant of the Company and has acquired, or will acquire, shares of the Company's common stock (the “Covered Shares”). The Parties want to set out the vesting, repurchase, and transfer terms that apply to the Covered Shares. The number of Covered Shares is {{shares}}, subject to adjustment for stock splits, stock dividends, recapitalizations, and similar events.",
        },
        { type: "heading", text: "1. Vesting of Covered Shares" },
        {
          type: "para",
          text: "Subject to Founder's continuous service to the Company (as an employee, officer, director, or consultant) from the Effective Date through each applicable vesting date, the Covered Shares vest as follows: (a) no Covered Shares vest before the cliff; (b) on the date that is {{cliffMonths}} months after the Effective Date (the “Cliff Date”), the percentage of Covered Shares equal to the number of months in the cliff divided by the total number of months in the vesting period vests; and (c) after the Cliff Date, an additional portion vests monthly on each monthly anniversary of the Effective Date, in an amount equal to one divided by the total number of months in the vesting period, until the Covered Shares are fully vested on the {{totalVestingYears}}-year anniversary of the Effective Date. Fractional shares will be rounded down, with the final installment adjusted so that 100% of the Covered Shares are vested on the final vesting date.",
        },
        { type: "vestingSchedule" },
        {
          type: "para",
          text: "For illustration, the schedule above assumes a {{totalVestingYears}}-year vesting period with a {{cliffMonths}}-month cliff. If the number of shares or the dates in this Agreement conflict with the Company's equity records, the Company's board-approved records control, subject to applicable law.",
        },
      ],
      [
        { type: "heading", text: "2. Termination of Service; Repurchase of Unvested Shares" },
        {
          type: "para",
          text: "If Founder's service to the Company ends for any reason, with or without cause, (a) vesting stops on the date service ends, (b) any Covered Shares that are not vested on that date (the “Unvested Shares”) remain subject to the Company's right to repurchase, and (c) the Company may repurchase all or any portion of the Unvested Shares at a price per share equal to the lower of (i) the price originally paid by Founder for those shares and (ii) their fair market value on the date of repurchase. The Company may exercise this repurchase right by written notice to Founder within ninety (90) days after the date service ends. Payment may be made in cash, by cancellation of indebtedness, or by any other lawful method agreed by the Parties.",
        },
        {
          type: "para",
          text: "Founder will promptly surrender any certificate or other evidence of ownership for Unvested Shares that the Company repurchases. Until the Company exercises its repurchase right, Founder will hold the Unvested Shares subject to this Agreement and will not transfer, pledge, or encumber them.",
        },
        { type: "heading", text: "3. Acceleration" },
        { type: "para", text: "{{accelerationClause}}" },
        {
          type: "para",
          text: "For purposes of this Section, “Change of Control” means a merger, consolidation, or other business combination in which the Company's stockholders before the transaction do not own a majority of the voting power of the surviving entity, or a sale of all or substantially all of the Company's assets. “Cause” and “Good Reason” have the meanings given in any written employment or offer letter between Founder and the Company, or, if none, as reasonably determined by the Company's board of directors acting in good faith.",
        },
        { type: "heading", text: "4. Restrictions on Transfer" },
        {
          type: "para",
          text: "Founder may not sell, assign, pledge, transfer, or otherwise dispose of any Covered Shares, whether vested or unvested, without the prior written consent of the Company's board of directors, except for transfers by will or the laws of descent and distribution. Any permitted transferee will take the Covered Shares subject to this Agreement. The Company may refuse to register any transfer that does not comply with this Agreement and applicable securities laws.",
        },
        { type: "heading", text: "5. Tax Matters and 83(b) Election" },
        {
          type: "para",
          text: "Founder acknowledges that the Covered Shares are subject to a substantial risk of forfeiture and that Founder has been advised to consult a qualified tax adviser before signing this Agreement. If the Covered Shares were or will be issued to Founder, Founder may elect under Section 83(b) of the Internal Revenue Code to be taxed on the value of the Covered Shares at the time of issuance rather than when they vest. Any such election must be filed with the Internal Revenue Service within thirty (30) days after the date of issuance. Founder is solely responsible for making a timely 83(b) election and for all taxes arising from the Covered Shares.",
        },
      ],
      [
        { type: "heading", text: "6. Additional Acknowledgments" },
        {
          type: "para",
          text: "Founder acknowledges that (a) no federal or state income tax withholding has been made with respect to the Covered Shares, and Founder will make arrangements acceptable to the Company for any required withholding when it becomes due; (b) the Company is not providing tax, legal, or financial advice to Founder; and (c) this Agreement does not create an employment or service relationship for any fixed term and does not limit either Party's right to end the relationship at any time, subject to any separate written agreement.",
        },
        { type: "heading", text: "7. Governing Law and Venue" },
        {
          type: "para",
          text: "This Agreement is governed by the laws of the State of {{governingState}}, without regard to its conflict-of-laws principles. The Parties submit to the exclusive jurisdiction of the state and federal courts located in {{governingState}} for any dispute arising out of or relating to this Agreement or the Covered Shares.",
        },
        { type: "heading", text: "8. Miscellaneous" },
        {
          type: "para",
          text: "This Agreement, together with any separate stock purchase or restricted stock agreement between the Parties, is the entire agreement of the Parties about the vesting of the Covered Shares and supersedes all prior discussions on that subject. In the event of a conflict, the terms of this Agreement control with respect to vesting, acceleration, and repurchase. This Agreement may be amended only by a written instrument signed by both Parties. If any provision is held unenforceable, the remaining provisions remain in full effect. This Agreement may be signed electronically and in counterparts.",
        },
        { type: "heading", text: "9. Signatures" },
        {
          type: "para",
          text: "By signing below, the Parties agree to the vesting, repurchase, acceleration, and transfer terms in this Agreement.",
        },
        { type: "signatures" },
      ],
    ],
  },
  {
    id: "advisor",
    name: "Startup Advisor Agreement",
    shortName: "Advisor Agreement",
    category: "Advisory",
    description:
      "Bring on an adviser with clear services, a defined equity grant, and vesting that protects the company if things change.",
    longDescription:
      "A lightweight advisory agreement for early-stage companies. It describes the services, term, equity compensation, vesting and cliff, independent-contractor status, confidentiality, and intellectual property. Use it when an adviser is helping with strategy, fundraising, product, or introductions.",
    accent: "#6C7FE0",
    tint: "#E8ECFB",
    ink: "#263269",
    badge: "Fast to send",
    minutes: 3,
    defaultTitle: "Advisor Agreement",
    signerRoles: [
      {
        key: "company",
        label: "Company",
        capacity: "Authorized signatory, Company",
        blurb: "Signs for the company engaging the adviser.",
      },
      {
        key: "advisor",
        label: "Advisor",
        capacity: "Advisor",
        blurb: "The adviser providing the services.",
      },
    ],
    fields: [
      {
        key: "companyName",
        label: "Company name",
        type: "text",
        placeholder: "Lumen Systems, Inc.",
        required: true,
      },
      {
        key: "companyState",
        label: "Company state",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
      {
        key: "advisorName",
        label: "Advisor's full name",
        type: "text",
        placeholder: "Priya Shah",
        required: true,
      },
      {
        key: "advisorAddress",
        label: "Advisor's notice address",
        type: "text",
        placeholder: "500 Howard St, San Francisco, CA 94105",
        required: true,
      },
      {
        key: "services",
        label: "Services",
        type: "textarea",
        placeholder: "Product strategy, go-to-market advice, and introductions",
        defaultValue:
          "product strategy, go-to-market advice, and introductions to prospective customers and investors",
        help: "Finish this sentence: “The Advisor will provide …”",
        required: true,
        wide: true,
      },
      {
        key: "advisoryStartDate",
        label: "Start date",
        type: "date",
        defaultValue: "today",
        required: true,
      },
      {
        key: "advisoryTermMonths",
        label: "Term (months)",
        type: "number",
        defaultValue: "12",
        required: true,
      },
      {
        key: "equityPercent",
        label: "Equity grant (% fully diluted)",
        type: "number",
        placeholder: "0.50",
        defaultValue: "0.50",
        help: "Enter a percentage, for example 0.50 for one-half of one percent.",
        required: true,
      },
      {
        key: "vestingMonths",
        label: "Equity vesting period (months)",
        type: "number",
        defaultValue: "24",
        required: true,
      },
      {
        key: "cliffMonths",
        label: "Equity cliff (months)",
        type: "number",
        defaultValue: "6",
        required: true,
      },
      {
        key: "cashFee",
        label: "Cash fee (optional)",
        type: "text",
        placeholder: "None",
        defaultValue: "None",
      },
      {
        key: "governingState",
        label: "Governing law (state)",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
    ],
    highlights: [
      "Flexible services description for strategy, product, or introductions",
      "Equity grant with a monthly vesting period and cliff",
      "Clear independent-contractor and confidentiality language",
      "Optional cash fee field — leave it as “None” for equity-only",
    ],
    pages: [
      [
        { type: "title", text: "STARTUP ADVISOR AGREEMENT" },
        { type: "subtitle", text: "Advisory services • Equity compensation" },
        {
          type: "preamble",
          text: "This Startup Advisor Agreement (this “Agreement”) is entered into as of {{advisoryStartDate}} (the “Effective Date”), by and between {{companyName}}, a {{companyState}} corporation (the “Company”), and {{advisorName}}, with a notice address at {{advisorAddress}} (“Advisor”). The Company and Advisor are each a “Party” and together the “Parties.”",
        },
        { type: "heading", text: "1. Advisory Services" },
        {
          type: "para",
          text: "The Company engages Advisor, and Advisor agrees to provide the Company with advice and assistance regarding {{services}} (the “Services”). Advisor will provide the Services with reasonable skill and care, using a schedule and methods that Advisor and the Company reasonably agree, and will keep the Company informed of material developments. Advisor is free to choose the time, place, and manner of performing the Services.",
        },
        { type: "heading", text: "2. Term and Termination" },
        {
          type: "para",
          text: "This Agreement begins on the Effective Date and continues for {{advisoryTermMonths}} months, unless terminated earlier as provided below. Either Party may terminate this Agreement at any time, with or without cause, by giving the other Party fourteen (14) days' written notice. Sections 3 through 8 survive termination.",
        },
        { type: "heading", text: "3. Compensation and Equity" },
        {
          type: "para",
          text: "In consideration for the Services, the Company will pay Advisor a cash fee of {{cashFee}}. In addition, subject to the approval of the Company's board of directors and the Company's equity incentive plan, the Company will grant Advisor an award covering {{equityPercent}}% of the Company's fully diluted capitalization as of the Effective Date (the “Advisor Award”).",
        },
        {
          type: "table",
          headers: ["Advisor Award term", "Details"],
          rows: [
            ["Vesting period", "{{vestingMonths}} months from the Effective Date"],
            ["Cliff", "{{cliffMonths}} months from the Effective Date"],
            ["Vesting after cliff", "Monthly, in equal installments over the remaining vesting period"],
            ["Acceleration", "None, unless expressly approved in writing by the Company's board"],
          ],
        },
        {
          type: "para",
          text: "The Advisor Award is subject to the terms of the Company's equity incentive plan and the applicable award agreement, which will control in the event of a conflict with this Agreement. No award is earned unless and until it is approved and granted by the Company's board of directors.",
        },
      ],
      [
        { type: "heading", text: "4. Independent Contractor" },
        {
          type: "para",
          text: "Advisor is an independent contractor and not an employee, partner, joint venturer, or agent of the Company. Advisor is not entitled to employee benefits, vacation pay, overtime, workers' compensation, or any other employment-related compensation. Advisor is solely responsible for all taxes, insurance, and expenses arising from the Services, except for expenses the Company has agreed in writing to reimburse in advance. Advisor has no authority to bind the Company or to enter into any agreement on the Company's behalf.",
        },
        { type: "heading", text: "5. Confidentiality" },
        {
          type: "para",
          text: "Advisor may receive non-public information about the Company's business, technology, customers, finances, fundraising, and plans (“Confidential Information”). Advisor will use Confidential Information only to perform the Services, will protect it with reasonable care, and will not disclose it to any third party without the Company's prior written consent. This obligation does not apply to information that is publicly available through no breach by Advisor, was lawfully known to Advisor before disclosure, or is required to be disclosed by law, provided Advisor gives the Company prompt notice where legally permitted. Advisor will return or destroy Confidential Information on the Company's request.",
        },
        { type: "heading", text: "6. Intellectual Property" },
        {
          type: "para",
          text: "All work product, deliverables, inventions, and materials created by Advisor specifically for the Company in the course of performing the Services (“Work Product”) will be the sole property of the Company. Advisor assigns to the Company all right, title, and interest in the Work Product and agrees to execute documents reasonably requested by the Company to perfect that assignment. Advisor retains ownership of pre-existing tools, methods, and know-how, and grants the Company a non-exclusive, perpetual, royalty-free license to use any of those items that are incorporated into the Work Product to the extent necessary for the Company to use and commercialize it.",
        },
        { type: "heading", text: "7. Conflicts and Conduct" },
        {
          type: "para",
          text: "Advisor represents that Advisor is not a party to any agreement or duty that would prevent Advisor from performing the Services and has disclosed to the Company any actual or potential conflict of interest, including any advisory or employment relationship with a competitor of the Company. Advisor will not use the Company's confidential information for the benefit of any other person or entity.",
        },
        { type: "heading", text: "8. Governing Law and Miscellaneous" },
        {
          type: "para",
          text: "This Agreement is governed by the laws of the State of {{governingState}}, without regard to its conflict-of-laws principles. This Agreement is the entire agreement of the Parties about the Services and supersedes all prior discussions on that subject. It may be amended only by a written instrument signed by both Parties. If any provision is held unenforceable, the remaining provisions remain in full effect. This Agreement may be signed electronically and in counterparts.",
        },
        { type: "heading", text: "9. Signatures" },
        {
          type: "para",
          text: "By signing below, the Parties agree to be bound by this Agreement.",
        },
        { type: "signatures" },
      ],
    ],
  },
  {
    id: "contractor",
    name: "Independent Contractor Agreement",
    shortName: "Contractor Agreement",
    category: "Hiring",
    description:
      "Hire a freelancer or agency with clear scope, payment terms, IP ownership, confidentiality, and termination rights.",
    longDescription:
      "A practical independent contractor agreement for design, development, marketing, and other project work. It covers the scope of services, term, compensation and expenses, independent contractor status, taxes, confidentiality, assignment of work product, warranties, and indemnification.",
    accent: "#D99A2B",
    tint: "#FBF0D8",
    ink: "#5B3C09",
    minutes: 4,
    defaultTitle: "Independent Contractor Agreement",
    signerRoles: [
      {
        key: "company",
        label: "Company",
        capacity: "Authorized signatory, Company",
        blurb: "Signs for the company hiring the contractor.",
      },
      {
        key: "contractor",
        label: "Contractor",
        capacity: "Independent Contractor",
        blurb: "The freelancer or agency doing the work.",
      },
    ],
    fields: [
      {
        key: "companyName",
        label: "Company name",
        type: "text",
        placeholder: "Lumen Systems, Inc.",
        required: true,
      },
      {
        key: "companyState",
        label: "Company state",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
      {
        key: "contractorName",
        label: "Contractor name",
        type: "text",
        placeholder: "Studio Fern LLC",
        required: true,
      },
      {
        key: "contractorAddress",
        label: "Contractor notice address",
        type: "text",
        placeholder: "88 Pine St, Portland, OR 97204",
        required: true,
      },
      {
        key: "services",
        label: "Services / scope of work",
        type: "textarea",
        placeholder: "Brand identity design, including logo, color system, and usage guide",
        defaultValue:
          "design services described in one or more written statements of work agreed by the Parties",
        help: "Finish this sentence: “The Contractor will provide …”",
        required: true,
        wide: true,
      },
      {
        key: "startDate",
        label: "Start date",
        type: "date",
        defaultValue: "today",
        required: true,
      },
      {
        key: "endDate",
        label: "End date (optional)",
        type: "date",
        help: "Leave blank for an open-ended engagement.",
      },
      {
        key: "fee",
        label: "Compensation",
        type: "text",
        placeholder: "$5,000 per month",
        defaultValue: "$5,000 per month",
        required: true,
      },
      {
        key: "paymentTerms",
        label: "Payment terms",
        type: "text",
        placeholder: "Net 15",
        defaultValue: "Net 15",
        help: "For example: Net 15, Net 30, or due on receipt.",
        required: true,
      },
      {
        key: "governingState",
        label: "Governing law (state)",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
    ],
    highlights: [
      "Scope of services with room for statements of work",
      "Compensation, invoicing, payment terms, and optional end date",
      "Work-product assignment and confidentiality protections",
      "Independent-contractor status and tax responsibility",
    ],
    pages: [
      [
        { type: "title", text: "INDEPENDENT CONTRACTOR AGREEMENT" },
        { type: "subtitle", text: "Services • Compensation • Work product" },
        {
          type: "preamble",
          text: "This Independent Contractor Agreement (this “Agreement”) is entered into as of {{startDate}} (the “Effective Date”), by and between {{companyName}}, a {{companyState}} corporation (the “Company”), and {{contractorName}}, with a notice address at {{contractorAddress}} (“Contractor”). The Company and Contractor are each a “Party” and together the “Parties.”",
        },
        { type: "heading", text: "1. Services" },
        {
          type: "para",
          text: "The Company engages Contractor, and Contractor agrees to provide, {{services}} (the “Services”). The Parties may describe specific deliverables, deadlines, and acceptance criteria in one or more written statements of work signed by both Parties. Each statement of work is incorporated into this Agreement. If a statement of work conflicts with this Agreement, this Agreement controls unless the statement of work expressly states otherwise.",
        },
        {
          type: "para",
          text: "Contractor will perform the Services with reasonable skill and care, in a professional and workmanlike manner, and in accordance with applicable law. Contractor will keep the Company reasonably informed of progress and will promptly raise any issue that may affect the schedule or budget.",
        },
        { type: "heading", text: "2. Term and Termination" },
        {
          type: "para",
          text: "This Agreement begins on the Effective Date and continues until {{endDate}}, if an end date is stated, or otherwise until terminated as provided below. Either Party may terminate this Agreement or any statement of work for convenience by giving the other Party fourteen (14) days' written notice. Either Party may terminate immediately if the other Party materially breaches this Agreement and fails to cure the breach within ten (10) days after written notice describing it.",
        },
        {
          type: "para",
          text: "On termination, the Company will pay Contractor for Services properly performed and approved through the termination date, and Contractor will deliver all work in progress and Work Product for which the Company has paid. Sections 3 through 10 survive termination.",
        },
        { type: "heading", text: "3. Compensation and Expenses" },
        {
          type: "para",
          text: "The Company will pay Contractor {{fee}} for the Services, in accordance with the following payment terms: {{paymentTerms}}, following the Company's receipt of an accurate invoice. Unless the Company has approved expenses in writing in advance, Contractor is responsible for all costs and expenses incurred in performing the Services. The Company will not be obligated to pay taxes, benefits, or other amounts on Contractor's behalf except as required by applicable law.",
        },
      ],
      [
        { type: "heading", text: "4. Independent Contractor Status" },
        {
          type: "para",
          text: "Contractor is an independent contractor and not an employee, partner, joint venturer, agent, or legal representative of the Company. Contractor controls the manner and means of performing the Services, subject to the Company's reasonable deadlines and specifications. Contractor is not entitled to employee benefits, paid vacation, sick leave, overtime, retirement contributions, workers' compensation, or unemployment benefits from the Company. Contractor has no authority to bind the Company or to incur obligations on the Company's behalf.",
        },
        { type: "heading", text: "5. Taxes and Insurance" },
        {
          type: "para",
          text: "Contractor is solely responsible for all federal, state, local, and foreign taxes, self-employment taxes, withholdings, and insurance arising from the compensation paid under this Agreement. Contractor will provide the Company with a completed Form W-9 (or the applicable equivalent) on request and will indemnify the Company for any tax liability, penalty, or interest arising from Contractor's failure to pay taxes properly. Contractor will maintain, at Contractor's own expense, insurance that is customary for Contractor's work, including workers' compensation insurance if required by law.",
        },
        { type: "heading", text: "6. Confidentiality" },
        {
          type: "para",
          text: "“Confidential Information” means non-public information disclosed by the Company to Contractor in connection with the Services, including business plans, product information, customer data, source code, designs, finances, and trade secrets. Contractor will use Confidential Information only to perform the Services, will protect it with at least reasonable care, and will not disclose it to any third party except to employees or subcontractors who need to know it and are bound by confidentiality obligations at least as protective as this Section. This Section does not apply to information that is publicly available through no fault of Contractor, was lawfully known to Contractor without a duty of confidentiality, or is required by law to be disclosed. On the Company's request or on termination, Contractor will return or destroy all Confidential Information.",
        },
        { type: "heading", text: "7. Intellectual Property" },
        {
          type: "para",
          text: "All deliverables, designs, code, documentation, inventions, and other materials conceived, created, or developed by Contractor in the course of performing the Services (the “Work Product”) are works made for hire for the Company to the fullest extent permitted by law. To the extent any Work Product is not a work made for hire, Contractor hereby irrevocably assigns to the Company all right, title, and interest in and to the Work Product, including all intellectual property rights. Contractor will execute any documents reasonably requested by the Company to evidence or perfect this assignment.",
        },
        {
          type: "para",
          text: "Contractor retains ownership of pre-existing tools, libraries, templates, and know-how that Contractor owned before the Effective Date or develops independently of the Services (“Contractor Materials”). Contractor grants the Company a non-exclusive, worldwide, perpetual, royalty-free, sublicensable license to use, reproduce, modify, and display any Contractor Materials incorporated into the Work Product to the extent necessary for the Company to use and commercialize the Work Product.",
        },
      ],
      [
        { type: "heading", text: "8. Representations and Warranties" },
        {
          type: "para",
          text: "Contractor represents and warrants that: (a) Contractor has the right and authority to enter into this Agreement and to grant the rights described in it; (b) the Services and Work Product will be original or will be used with proper authorization, and will not infringe, misappropriate, or violate any third party's intellectual property, privacy, or other rights; (c) Contractor will comply with all applicable laws in performing the Services; and (d) Contractor is not subject to any contract or duty that conflicts with this Agreement. The Company represents and warrants that it has the authority to enter into this Agreement.",
        },
        { type: "heading", text: "9. Indemnification" },
        {
          type: "para",
          text: "Contractor will defend, indemnify, and hold harmless the Company and its officers, directors, employees, and agents from and against any claims, damages, liabilities, costs, and reasonable attorneys' fees arising out of or relating to (a) Contractor's breach of this Agreement, (b) Contractor's performance of the Services, or (c) any allegation that the Work Product infringes or misappropriates a third party's intellectual property rights. The Company will promptly notify Contractor of any covered claim and will reasonably cooperate in the defense, at Contractor's expense. Contractor may not settle a claim in a way that admits fault by the Company or imposes obligations on the Company without its prior written consent.",
        },
        { type: "heading", text: "10. Limitation of Liability" },
        {
          type: "para",
          text: "Except for (a) Contractor's indemnification obligations, (b) a Party's breach of confidentiality, (c) Contractor's infringement of intellectual property rights, or (d) amounts owed under this Agreement, neither Party is liable to the other for any indirect, incidental, special, consequential, or punitive damages, or for lost profits or lost data, even if advised of the possibility. The Company's total liability under this Agreement will not exceed the total compensation paid or payable to Contractor in the twelve (12) months before the event giving rise to the claim.",
        },
        { type: "heading", text: "11. Governing Law and Miscellaneous" },
        {
          type: "para",
          text: "This Agreement is governed by the laws of the State of {{governingState}}, without regard to its conflict-of-laws principles. This Agreement and any signed statements of work are the entire agreement of the Parties about the Services and supersede all prior discussions on that subject. Neither Party may assign this Agreement without the other Party's prior written consent, except to a successor in connection with a merger or sale of substantially all assets. This Agreement may be amended only in writing signed by both Parties. If any provision is held unenforceable, the remaining provisions remain in full effect. This Agreement may be signed electronically and in counterparts.",
        },
        { type: "heading", text: "12. Signatures" },
        {
          type: "para",
          text: "By signing below, the Parties agree to be bound by this Agreement.",
        },
        { type: "signatures" },
      ],
    ],
  },
  {
    id: "offer-letter",
    name: "Employment Offer Letter",
    shortName: "Offer Letter",
    category: "Hiring",
    description:
      "Make a clean, at-will job offer with the role, start date, salary, benefits, and confidentiality terms in one place.",
    longDescription:
      "A simple offer letter for a full-time employee. It confirms the role, manager, start date, salary, benefits, at-will employment, and the confidentiality and invention-assignment terms that apply when the candidate joins. It is written for a U.S.-style at-will arrangement and can be edited before sending.",
    accent: "#2B9C8A",
    tint: "#DDF3EE",
    ink: "#11463E",
    minutes: 2,
    defaultTitle: "Employment Offer Letter",
    signerRoles: [
      {
        key: "company",
        label: "Company",
        capacity: "Authorized signatory, Company",
        blurb: "Signs for the company making the offer.",
      },
      {
        key: "candidate",
        label: "Candidate",
        capacity: "Candidate",
        blurb: "The person accepting the offer.",
      },
    ],
    fields: [
      {
        key: "companyName",
        label: "Company name",
        type: "text",
        placeholder: "Lumen Systems, Inc.",
        required: true,
      },
      {
        key: "candidateName",
        label: "Candidate's full name",
        type: "text",
        placeholder: "Jordan Lee",
        required: true,
      },
      {
        key: "roleTitle",
        label: "Job title",
        type: "text",
        placeholder: "Senior Product Designer",
        required: true,
      },
      {
        key: "managerName",
        label: "Reports to",
        type: "text",
        placeholder: "Maya Chen, Head of Product",
        required: true,
      },
      {
        key: "annualSalary",
        label: "Annual base salary",
        type: "text",
        placeholder: "$145,000",
        required: true,
      },
      {
        key: "startDate",
        label: "Proposed start date",
        type: "date",
        defaultValue: "today",
        required: true,
      },
      {
        key: "governingState",
        label: "Governing law (state)",
        type: "text",
        placeholder: "Delaware",
        defaultValue: "Delaware",
        required: true,
      },
    ],
    highlights: [
      "Offer summary with role, manager, start date, and salary",
      "At-will employment language (U.S.-style)",
      "Confidentiality, invention assignment, and work eligibility conditions",
      "Short two-page format that is quick for candidates to review",
    ],
    pages: [
      [
        { type: "title", text: "EMPLOYMENT OFFER LETTER" },
        { type: "subtitle", text: "Confidential • Candidate offer" },
        { type: "preamble", text: "{{startDate}}" },
        { type: "para", text: "Dear {{candidateName}}," },
        {
          type: "para",
          text: "{{companyName}} (the “Company”) is pleased to offer you the position of {{roleTitle}}, reporting to {{managerName}}. Your proposed start date is {{startDate}}. This letter describes the main terms of the offer. It is not a contract for a fixed term, and it does not change the at-will nature of your employment described in Section 3.",
        },
        { type: "heading", text: "1. Position and Duties" },
        {
          type: "para",
          text: "You will perform the duties of {{roleTitle}} and such other reasonable duties as the Company may assign from time to time, consistent with your experience and role. You will devote your full working time and attention to the Company's business, subject to the Company's policies on outside activities. You will work at the times and locations the Company reasonably designates.",
        },
        { type: "heading", text: "2. Compensation" },
        {
          type: "para",
          text: "Your annual base salary will be {{annualSalary}}, payable in accordance with the Company's regular payroll schedule and subject to applicable tax withholdings and deductions. Your salary may be reviewed from time to time in the Company's discretion. You may also be eligible for an annual bonus or equity award, as determined by the Company's board of directors. Any bonus or equity award is discretionary unless a separate written plan or award agreement says otherwise.",
        },
        { type: "heading", text: "3. At-Will Employment" },
        {
          type: "para",
          text: "Your employment with the Company is “at will.” This means that either you or the Company may end the employment relationship at any time, with or without cause and with or without advance notice. Nothing in this letter, any Company policy, or any statement by a Company representative creates a fixed term of employment or a promise of continued employment, except a written agreement signed by an authorized officer of the Company.",
        },
        { type: "heading", text: "4. Benefits and Paid Time Off" },
        {
          type: "para",
          text: "You will be eligible to participate in the employee benefit plans and paid time off policies that the Company makes available to similarly situated employees, subject to the terms and eligibility rules of those plans and policies. The Company may change or end any benefit or policy at any time, subject to applicable law. You will receive a summary of current benefits during onboarding.",
        },
        { type: "heading", text: "5. Conditions of Employment" },
        {
          type: "para",
          text: "This offer is contingent on (a) your satisfactory completion of the Company's background and reference checks, to the extent permitted by law; (b) your providing documentation establishing your identity and authorization to work in the country where you will be employed; and (c) your signing the Company's confidential information and invention assignment agreement. You confirm that you are not bound by any agreement that would prevent you from performing your duties for the Company and that you have disclosed any potential conflicts of interest.",
        },
      ],
      [
        { type: "heading", text: "6. Confidentiality and Invention Assignment" },
        {
          type: "para",
          text: "As a condition of employment, you will sign the Company's Confidential Information and Invention Assignment Agreement. You will keep the Company's confidential information secret and use it only for Company purposes. You will assign to the Company all inventions, works, and innovations that you develop during your employment in the course of your work, to the extent permitted by applicable law. You will not bring to the Company or use in your work any confidential information or intellectual property belonging to a former employer or other third party.",
        },
        { type: "heading", text: "7. Outside Activities" },
        {
          type: "para",
          text: "You may engage in civic, charitable, educational, and passive personal investment activities, and other outside activities that do not compete with the Company, conflict with your duties, or harm the Company's reputation or business. You will obtain the Company's written approval before serving on the board of a for-profit company or accepting paid advisory work that could reasonably conflict with your role.",
        },
        { type: "heading", text: "8. Entire Agreement" },
        {
          type: "para",
          text: "This letter, together with the confidential information and invention assignment agreement and any equity award documents you sign, is the entire agreement between you and the Company regarding the offer. It supersedes all prior or contemporaneous discussions, representations, or agreements about the terms of employment. This letter may be amended only in a written document signed by you and an authorized officer of the Company.",
        },
        { type: "heading", text: "9. Governing Law" },
        {
          type: "para",
          text: "This letter is governed by the laws of the State of {{governingState}}, without regard to its conflict-of-laws principles. Nothing in this letter limits any rights you may have under applicable employment law.",
        },
        {
          type: "para",
          text: "We are excited to have you join the team. To accept this offer, please sign below. This offer remains open for five (5) business days from the date of this letter unless the Company extends it in writing.",
        },
        { type: "signatures" },
      ],
    ],
  },
];

export const TEMPLATE_MAP: Record<TemplateId, TemplateDef> = TEMPLATES.reduce(
  (map, template) => {
    map[template.id] = template;
    return map;
  },
  {} as Record<TemplateId, TemplateDef>,
);

export function isTemplateId(value: string | undefined): value is TemplateId {
  return !!value && value in TEMPLATE_MAP;
}

export const CATEGORIES: Array<"All" | TemplateCategory> = [
  "All",
  "Confidentiality",
  "Equity",
  "Advisory",
  "Hiring",
];

type TemplateCategory = TemplateDef["category"];
