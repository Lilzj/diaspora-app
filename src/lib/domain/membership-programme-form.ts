// ─────────────────────────────────────────────────────────────────────────────
// Membership programme form (16 Dec 2026)
//
// What the setup screen holds while an organiser edits, and how it becomes the
// programme write. Kept out of the screen so the rules are tested without
// rendering it.
//
// ── Three rules the server sets, and this file keeps ─────────────────────────
//
// **Tiers are replaced wholesale.** `PUT …/membership` replaces the tier list:
// a tier sent without its id is a new one, and the old one is removed — which
// the server refuses while it has members. So every tier read from the server
// carries its id back, and so does every benefit whose title is kept.
//
// **A free tier has no price.** Not zero: the server refuses a zero, and the
// absence is what "free" means on every screen that reads a tier.
//
// **An age rule cannot be sent back.** A requirement of kind `Age` stores a
// minimum age that the read never returns, and the write rebuilds requirements
// from what it is sent, so re-saving a tier that has one would blank the age.
// This form does not edit requirements: it sends each one back as it came, and
// refuses to save a programme with an age rule rather than erase it.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BillingPeriod,
  MembershipBenefit,
  MembershipBenefitInput,
  MembershipProgramme,
  MembershipRequirement,
  MembershipTierInput,
  MembershipVisibility,
  SaveMembershipProgrammeRequest,
} from '@/types/community-advanced';

/** `CommunityProgrammeLimits` on the server. */
export const PROGRAMME_LIMITS = {
  summary: 600,
  tierName: 160,
  tiers: 20,
  benefitsPerTier: 30,
} as const;

export interface TierDraft {
  /** Present on a tier the server already has. */
  tierId: string | null;
  name: string;
  description: string;
  /** As typed. Empty is a free tier. */
  price: string;
  /** The tier's own currency when it already has a price; the organiser's otherwise. */
  currency: string;
  billingPeriod: BillingPeriod;
  /** As typed. Empty is no limit. */
  capacity: string;
  isRecommended: boolean;
  /** One benefit per line. */
  benefits: string;
  /** The benefits the server returned, so a kept title keeps its id. */
  savedBenefits: MembershipBenefit[];
  /** Sent back as they came: this form does not edit them. */
  requirements: MembershipRequirement[];
  /** Members on the tier now. A tier with members cannot be removed. */
  filledCount: number;
}

export interface ProgrammeDraft {
  summary: string;
  visibility: MembershipVisibility;
  isOpen: boolean;
  requiresApproval: boolean;
  tiers: TierDraft[];
}

export function emptyTier(currency: string): TierDraft {
  return {
    tierId: null,
    name: '',
    description: '',
    price: '',
    currency,
    billingPeriod: 'Yearly',
    capacity: '',
    isRecommended: false,
    benefits: '',
    savedBenefits: [],
    requirements: [],
    filledCount: 0,
  };
}

export function emptyProgramme(currency: string): ProgrammeDraft {
  return {
    summary: '',
    visibility: 'Public',
    isOpen: true,
    requiresApproval: true,
    tiers: [emptyTier(currency)],
  };
}

/** The saved programme as the form edits it. `currency` is used for tiers that have no price yet. */
export function draftFromProgramme(programme: MembershipProgramme, currency: string): ProgrammeDraft {
  const tiers = [...programme.tiers].sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    summary: programme.summary,
    visibility: programme.visibility,
    isOpen: programme.isOpen,
    requiresApproval: programme.requiresApproval,
    tiers:
      tiers.length === 0
        ? [emptyTier(currency)]
        : tiers.map((tier) => ({
            tierId: tier.tierId,
            name: tier.name,
            description: tier.description ?? '',
            price: tier.price ? String(tier.price.amount) : '',
            currency: tier.price?.currency ?? currency,
            billingPeriod: tier.billingPeriod,
            capacity: tier.capacity != null ? String(tier.capacity) : '',
            isRecommended: tier.isRecommended,
            benefits: tier.benefits.map((benefit) => benefit.title).join('\n'),
            savedBenefits: tier.benefits,
            requirements: tier.requirements,
            filledCount: tier.filledCount,
          })),
  };
}

/** Empty is free (`null`); anything else must be a number above zero. */
export function parsePrice(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (!trimmed) return null;
  // Two flat patterns rather than one with an optional group: digits, or digits and a fraction.
  if (!/^\d+$/.test(trimmed) && !/^\d+\.\d+$/.test(trimmed)) return 'invalid';
  const amount = Number(trimmed);
  return amount > 0 ? amount : 'invalid';
}

/** Empty is no limit (`null`); anything else must be a whole number above zero. */
export function parseCapacity(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (!/^\d+$/.test(trimmed)) return 'invalid';
  const places = Number(trimmed);
  return places > 0 ? places : 'invalid';
}

/** The benefit titles typed, one per line, blank lines dropped. */
export function benefitTitles(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function tierLabel(tier: TierDraft, index: number): string {
  const name = tier.name.trim();
  return name ? `“${name}”` : `tier ${index + 1}`;
}

/** What the form still needs before the server would take it, in words. Empty when it is ready. */
export function stillNeeded(draft: ProgrammeDraft): string[] {
  const needs: string[] = [];
  const summary = draft.summary.trim();

  if (!summary) needs.push('a summary');
  else if (summary.length > PROGRAMME_LIMITS.summary) {
    needs.push(`a shorter summary (${PROGRAMME_LIMITS.summary} characters at most)`);
  }

  if (draft.tiers.length === 0) needs.push('at least one tier');
  if (draft.tiers.length > PROGRAMME_LIMITS.tiers) needs.push(`${PROGRAMME_LIMITS.tiers} tiers at most`);

  draft.tiers.forEach((tier, index) => {
    const label = tierLabel(tier, index);
    const name = tier.name.trim();

    if (!name) needs.push(`a name for tier ${index + 1}`);
    else if (name.length > PROGRAMME_LIMITS.tierName) {
      needs.push(`a shorter name for ${label} (${PROGRAMME_LIMITS.tierName} characters at most)`);
    }
    if (parsePrice(tier.price) === 'invalid') {
      needs.push(`a price above zero for ${label}, or no price for a free tier`);
    }
    if (parseCapacity(tier.capacity) === 'invalid') {
      needs.push(`a whole number of places for ${label}, or none for no limit`);
    }
    if (benefitTitles(tier.benefits).length > PROGRAMME_LIMITS.benefitsPerTier) {
      needs.push(`${PROGRAMME_LIMITS.benefitsPerTier} benefits at most for ${label}`);
    }
  });

  return needs;
}

/**
 * The tiers holding an age rule, which this form cannot send back without
 * erasing the age (see the file header). Saving is refused while any exist.
 */
export function tiersWithAgeRules(draft: ProgrammeDraft): string[] {
  return draft.tiers
    .map((tier, index) => (tier.requirements.some((rule) => rule.kind === 'Age') ? tierLabel(tier, index) : null))
    .filter((label): label is string => label !== null);
}

/** Recommends one tier, or none. Recommending one un-recommends the others. */
export function withRecommended(draft: ProgrammeDraft, index: number, recommended: boolean): ProgrammeDraft {
  return {
    ...draft,
    tiers: draft.tiers.map((tier, position) => ({
      ...tier,
      isRecommended: position === index ? recommended : recommended ? false : tier.isRecommended,
    })),
  };
}

/** A tier with members cannot be removed, and a programme keeps at least one tier. */
export function canRemoveTier(draft: ProgrammeDraft, index: number): boolean {
  return draft.tiers.length > 1 && (draft.tiers[index]?.filledCount ?? 0) === 0;
}

function toBenefits(tier: TierDraft): MembershipBenefitInput[] {
  // Each saved benefit lends its id once, so two lines with the same title
  // become one kept benefit and one new one rather than two claims on one id.
  const unclaimed = [...tier.savedBenefits];

  return benefitTitles(tier.benefits)
    .slice(0, PROGRAMME_LIMITS.benefitsPerTier)
    .map((title) => {
      const at = unclaimed.findIndex((saved) => saved.title.trim().toLowerCase() === title.toLowerCase());
      if (at < 0) return { title, isActive: true };

      const [kept] = unclaimed.splice(at, 1);
      return {
        id: kept.id,
        title,
        description: kept.description ?? null,
        icon: kept.icon ?? null,
        isActive: kept.isActive,
      };
    });
}

function toTierInput(tier: TierDraft, index: number): MembershipTierInput {
  const price = parsePrice(tier.price);
  const capacity = parseCapacity(tier.capacity);
  const priced = typeof price === 'number';

  return {
    tierId: tier.tierId,
    name: tier.name.trim(),
    description: tier.description.trim() || null,
    priceAmount: priced ? price : null,
    currency: priced ? tier.currency : null,
    billingPeriod: tier.billingPeriod,
    capacity: typeof capacity === 'number' ? capacity : null,
    isRecommended: tier.isRecommended,
    sortOrder: index,
    benefits: toBenefits(tier),
    requirements: tier.requirements.map((rule) => ({
      id: rule.id,
      label: rule.label,
      description: rule.description ?? null,
      kind: rule.kind,
      actionRoute: rule.actionRoute ?? null,
    })),
  };
}

/** The programme write. Call only once {@link stillNeeded} is empty. */
export function toSaveRequest(organizationId: string, draft: ProgrammeDraft): SaveMembershipProgrammeRequest {
  return {
    organizationId,
    summary: draft.summary.trim(),
    visibility: draft.visibility,
    isOpen: draft.isOpen,
    requiresApproval: draft.requiresApproval,
    tiers: draft.tiers.map(toTierInput),
  };
}
