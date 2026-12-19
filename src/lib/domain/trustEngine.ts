import { useTrustStore } from '@/store/trust';
import { useAuthStore } from '@/store/auth';
import { useReputationStore } from '@/store/reputation';
import { grantsCommunityAccess } from '@/lib/domain/access-state';
import type { FeatureRequirementItem, FeatureUnlockRequirement } from '@/types/trust';
import { countNoun } from '@/lib/domain/value-words';

/**
 * The country a trust reading is about: the one asked for, else the member's
 * verified country of residence, else none (which matches no country's points).
 */
function resolveTrustCountry(targetCountryCode: string | null | undefined): string {
  const asked = targetCountryCode?.trim();
  if (asked) return asked.toUpperCase();
  return (useAuthStore.getState().user?.residenceCountry ?? '').trim().toUpperCase();
}

// Configurable threshold values
export const GOVERNANCE_CONFIG = {
  // 15 Sep 2026: a verified account is enough to publish a guide, list a home
  // or sell an item, and the Guides, Housing and Marketplace services check
  // that. Kept equal to the server's `DefaultTrustRequirements`.
  GUIDE_PUBLISHING: {
    MIN_REPUTATION: 0,
    MIN_RESIDENCE_YEARS: 0,
    REQUIRE_IDENTITY: false,
    REQUIRE_PHONE: false,
    REQUIRE_COUNTRY: false,
    MIN_PROFILE_COMPLETE: 75,
  },
  // 14 Sep 2026: a verified account is enough to post a job, and the Jobs
  // service checks that. Kept equal to the server's `DefaultTrustRequirements`.
  JOB_POSTING: {
    MIN_REPUTATION: 0,
    MIN_RESIDENCE_YEARS: 0,
    REQUIRE_IDENTITY: false,
    REQUIRE_PHONE: false,
    REQUIRE_COUNTRY: false,
    MIN_PROFILE_COMPLETE: 80,
  },
  HOUSING_POSTING: {
    MIN_REPUTATION: 0,
    MIN_RESIDENCE_YEARS: 0,
    REQUIRE_IDENTITY: false,
    REQUIRE_PHONE: false,
    REQUIRE_COUNTRY: false,
    MIN_PROFILE_COMPLETE: 70,
  },
  MARKETPLACE_SELLING: {
    MIN_REPUTATION: 0,
    MIN_RESIDENCE_YEARS: 0,
    REQUIRE_IDENTITY: false,
    REQUIRE_PHONE: false,
    REQUIRE_COUNTRY: false,
    MIN_PROFILE_COMPLETE: 50,
  },
  COMMENTING: {
    MIN_REPUTATION: 10,
    MIN_RESIDENCE_YEARS: 0,
    REQUIRE_IDENTITY: false,
    REQUIRE_PHONE: true,
    REQUIRE_COUNTRY: false,
    MIN_PROFILE_COMPLETE: 40,
  },
};

// Simulated store for uploaded cover photo URIs to prevent fraud/image reuse
const uploadedImagesHistory: Record<string, number> = {};

export const TrustEngine = {
  /**
   * 1. Onboarding Eligibility Check
   * Check if Country of Origin !== Current Country of Residence
   */
  evaluateEligibility(originCountryCode: string, residenceCountryCode: string) {
    if (!originCountryCode || !residenceCountryCode) {
      return { eligible: false, reason: 'Missing country values.' };
    }
    if (originCountryCode.toUpperCase() === residenceCountryCode.toUpperCase()) {
      return {
        eligible: false,
        reason: 'Diaspora is intended strictly for diaspora communities living outside their country of origin. You cannot join if you live in your origin country.',
      };
    }
    return { eligible: true };
  },

  /**
   * Onboarding / Login GPS Location Check
   * Matches Current Country of Residence with Detected Geolocation Country
   */
  evaluateLocationMatch(residenceCountryName: string, gpsCountryName: string) {
    if (!residenceCountryName || !gpsCountryName) {
      return { verified: false, detected: gpsCountryName, expected: residenceCountryName };
    }
    const match = residenceCountryName.trim().toLowerCase() === gpsCountryName.trim().toLowerCase();
    return {
      verified: match,
      detected: gpsCountryName,
      expected: residenceCountryName,
    };
  },

  /**
   * Central Authorization Check
   * Determines if a user action is allowed under governance constraints.
   */
  evaluateAction(
    action:
      | 'ViewGuide'
      | 'PublishGuide'
      | 'CreateJob'
      | 'PostHousing'
      | 'SellItem'
      | 'CreateEvent'
      | 'PublishUpdate'
      | 'Comment'
      | 'Report'
      | 'Follow'
      | 'Save'
      | 'Like'
      | 'Share',
    targetCountryCode?: string,
    dryRun: boolean = true
  ): {
    allowed: boolean;
    code: 'ALLOW' | 'DENIED' | 'RATE_LIMITED' | 'COOLDOWN' | 'HEALTH_RESTRICTED';
    reason?: string;
    waitTimeSec?: number;
    unmetRequirements?: string[];
  } {
    const authStore = useAuthStore.getState();
    const trustStore = useTrustStore.getState();
    const repStore = useReputationStore.getState();

    // Central check: Account must be verified for community actions
    const accountState = authStore.user?.accountState || 'LimitedAccess';
    if (!grantsCommunityAccess(accountState)) {
      return {
        allowed: false,
        code: 'DENIED',
        reason: 'Community access is restricted. Please complete Diaspora verification to unlock this action.',
        unmetRequirements: ['Diaspora verification'],
      };
    }

    // 1. Check account suspension or restricted status
    if (trustStore.healthStatus.health === 'Suspended') {
      return {
        allowed: false,
        code: 'HEALTH_RESTRICTED',
        reason: 'Your account has been suspended due to violations of our Community Guidelines.',
      };
    }

    if (trustStore.healthStatus.health === 'Restricted') {
      // Restricted health allows reading and liking but blocks all publishing operations
      if (
        [
          'PublishGuide',
          'CreateJob',
          'PostHousing',
          'SellItem',
          'CreateEvent',
          'PublishUpdate',
          'Comment',
        ].includes(action)
      ) {
        return {
          allowed: false,
          code: 'HEALTH_RESTRICTED',
          reason: 'Your account is under posting restrictions. Please contact support or resolve active appeals.',
        };
      }
    }

    // 2. Evaluate Rate Limits & Cooldowns
    let limitCount = 50;
    let windowMs = 24 * 60 * 60 * 1000; // 1 day
    let cooldownMs = 2000; // 2 seconds between likes/comments

    if (action === 'Comment') {
      limitCount = 30; // Max 30 comments per day
      cooldownMs = 5000; // 5 seconds cooldown
    } else if (action === 'Like') {
      limitCount = 100;
      cooldownMs = 1000;
    } else if (action === 'PublishUpdate') {
      limitCount = 10;
      cooldownMs = 30000; // 30 seconds
    } else if (action === 'PublishGuide') {
      limitCount = 3; // Max 3 guides per day
      cooldownMs = 60000; // 1 min
    } else if (action === 'CreateJob' || action === 'PostHousing' || action === 'SellItem') {
      limitCount = 5;
      cooldownMs = 10000; // 10 seconds
    }

    const rateResult = trustStore.checkAndRecordActionRateLimit(
      action,
      limitCount,
      windowMs,
      cooldownMs,
      dryRun
    );
    if (!rateResult.allowed) {
      return {
        allowed: false,
        code: rateResult.waitTimeSec && rateResult.waitTimeSec <= 5 ? 'COOLDOWN' : 'RATE_LIMITED',
        reason: `Please wait. Rate limit active.`,
        waitTimeSec: rateResult.waitTimeSec,
      };
    }

    // 3. Evaluate Publishing Capability Criteria
    const userRep = repStore.reputation;
    const isPhoneVerified = trustStore.verifications.Phone === 'Approved';
    // ── The biometric check is gone ──────────────────────────────────────────
    //
    // `verifications.Identity` was the Stripe biometric face match, shown in the
    // Trust Centre as "Stripe Biometric Match" and gating publishing, feature
    // unlocks and the risk score.
    //
    // It is removed, and **Diaspora Verification takes over everything it
    // gated**. That check — nationality and residence documents, reviewed by
    // Diaspora — already establishes the same thing for the same member, so
    // requiring both meant a second identity hurdle for no additional
    // assurance, and left members verified-but-locked with nothing useful to do
    // about it.
    //
    // `REQUIRE_IDENTITY` is read against the country verification now rather
    // than deleted, so a deployment that wants the requirement still has the
    // switch — it simply points at the check that survived.
    const isCountryVerified = trustStore.verifications.Country === 'Approved';
    const isIdVerified = isCountryVerified;

    // The country asked about, else where the member lives. It was 'GB'.
    const country = resolveTrustCountry(targetCountryCode);

    // Find country-specific reputation points
    const countryRep = trustStore.countryReputations.find(
      (c) => c.countryCode.toUpperCase() === country
    );
    const countryPoints = countryRep ? countryRep.points : 0;
    
    // Simulating residency years based on UK timeline or first item
    const currentCountryInterval = trustStore.experienceTimeline.find(
      (i) => i.countryCode.toUpperCase() === country
    );
    const residencyYears = currentCountryInterval ? (currentCountryInterval.endYear ? (currentCountryInterval.endYear - currentCountryInterval.startYear) : (2026 - currentCountryInterval.startYear)) : 0;

    const unmet: string[] = [];

    if (action === 'PublishGuide') {
      const cfg = GOVERNANCE_CONFIG.GUIDE_PUBLISHING;
      // The server's words for each (`EligibilityEvaluator`), in sentence case since backend #131.
      if (cfg.REQUIRE_PHONE && !isPhoneVerified) unmet.push('Phone verification');
      if (cfg.REQUIRE_IDENTITY && !isIdVerified) unmet.push('Diaspora verification');
      if (cfg.REQUIRE_COUNTRY && !isCountryVerified) unmet.push('Country residency verification');
      if (countryPoints < cfg.MIN_REPUTATION) {
        unmet.push(`Requires ${cfg.MIN_REPUTATION} reputation in target country (you have ${countryPoints})`);
      }
      if (residencyYears < cfg.MIN_RESIDENCE_YEARS) {
        unmet.push(`Requires ${cfg.MIN_RESIDENCE_YEARS} years residence (you have ${residencyYears} ${countNoun(residencyYears, 'yr')})`);
      }

      if (unmet.length > 0) {
        return {
          allowed: false,
          code: 'DENIED',
          reason: 'You do not meet the governance prerequisites to publish guides in this country.',
          unmetRequirements: unmet,
        };
      }
    }

    if (action === 'CreateJob') {
      const cfg = GOVERNANCE_CONFIG.JOB_POSTING;
      if (cfg.REQUIRE_PHONE && !isPhoneVerified) unmet.push('Phone verification');
      if (cfg.REQUIRE_IDENTITY && !isIdVerified) unmet.push('Diaspora verification');
      if (cfg.REQUIRE_COUNTRY && !isCountryVerified) unmet.push('Country residency verification');
      if (countryPoints < cfg.MIN_REPUTATION) {
        unmet.push(`Requires ${cfg.MIN_REPUTATION} reputation (you have ${countryPoints})`);
      }

      if (unmet.length > 0) {
        return {
          allowed: false,
          code: 'DENIED',
          reason: 'Job listing publishing requires higher identity and country verified levels.',
          unmetRequirements: unmet,
        };
      }
    }

    if (action === 'PostHousing') {
      const cfg = GOVERNANCE_CONFIG.HOUSING_POSTING;
      if (cfg.REQUIRE_PHONE && !isPhoneVerified) unmet.push('Phone verification');
      // The server's words, as for guides and jobs; this one alone said "Country verification".
      if (cfg.REQUIRE_COUNTRY && !isCountryVerified) unmet.push('Country residency verification');
      if (countryPoints < cfg.MIN_REPUTATION) {
        unmet.push(`Requires ${cfg.MIN_REPUTATION} reputation (you have ${countryPoints})`);
      }

      if (unmet.length > 0) {
        return {
          allowed: false,
          code: 'DENIED',
          reason: 'Housing listings require verified residence status.',
          unmetRequirements: unmet,
        };
      }
    }

    return { allowed: true, code: 'ALLOW' };
  },

  /**
   * Generates requirements data checklists for visual Feature Unlock progress meters
   */
  getFeatureUnlockRequirements(targetCountryCode?: string | null): FeatureUnlockRequirement[] {
    const trustStore = useTrustStore.getState();
    // The country asked about, else where the member lives. It defaulted to 'GB'.
    const country = resolveTrustCountry(targetCountryCode);
    const repStore = useReputationStore.getState();

    const isPhoneVerified = trustStore.verifications.Phone === 'Approved';
    const isCountryVerified = trustStore.verifications.Country === 'Approved';

    const countryRep = trustStore.countryReputations.find(
      (c) => c.countryCode.toUpperCase() === country
    );
    const countryPoints = countryRep ? countryRep.points : 0;

    const currentCountryInterval = trustStore.experienceTimeline.find(
      (i) => i.countryCode.toUpperCase() === country
    );
    const residencyYears = currentCountryInterval ? (currentCountryInterval.endYear ? (currentCountryInterval.endYear - currentCountryInterval.startYear) : (2026 - currentCountryInterval.startYear)) : 0;

    // A row for each requirement the feature has and none for one it has not,
    // in the server's order and words (`EligibilityEvaluator`). The rows were a
    // fixed list filtered by their own words: the phone row was never filtered,
    // and once #200 (18 Dec 2026) put the words in sentence case the filters
    // looking for "Residency in", "Reputation" and "Duration" matched nothing,
    // so every feature listed residency, 0 points and 0 years it never asked
    // for. What a row says no longer decides whether it is there.
    //
    // No identity row, as before: the biometric check it showed is gone, and
    // `evaluateAction` reads `REQUIRE_IDENTITY` against Diaspora verification.
    const evaluate = (
      reqPhone: boolean,
      reqCountry: boolean,
      minRep: number,
      minResidence: number
    ) => {
      const requirements: FeatureRequirementItem[] = [];

      if (reqPhone) {
        requirements.push({
          description: 'Verified phone number',
          isMet: isPhoneVerified,
          currentProgress: isPhoneVerified ? 'Verified' : 'Pending binding',
        });
      }

      if (reqCountry) {
        requirements.push({
          description: `Verified residency in ${country || 'your country'}`,
          isMet: isCountryVerified,
          currentProgress: isCountryVerified ? 'Verified' : 'Unverified',
        });
      }

      if (minRep > 0) {
        requirements.push({
          description: `Country reputation points (requires ${minRep})`,
          isMet: countryPoints >= minRep,
          currentProgress: `${countryPoints} / ${minRep} ${countNoun(minRep, 'pt')}`,
        });
      }

      if (minResidence > 0) {
        requirements.push({
          description: `Residence duration (requires ${minResidence} ${countNoun(minResidence, 'year')})`,
          isMet: residencyYears >= minResidence,
          // Counted against the requirement, as the points are: "0 / 2 yrs", not "0 / 2 yr".
          currentProgress: `${residencyYears} / ${minResidence} ${countNoun(minResidence, 'yr')}`,
        });
      }

      return { isUnlocked: requirements.every((r) => r.isMet), requirements };
    };

    const gPub = evaluate(
      GOVERNANCE_CONFIG.GUIDE_PUBLISHING.REQUIRE_PHONE,
      GOVERNANCE_CONFIG.GUIDE_PUBLISHING.REQUIRE_COUNTRY,
      GOVERNANCE_CONFIG.GUIDE_PUBLISHING.MIN_REPUTATION,
      GOVERNANCE_CONFIG.GUIDE_PUBLISHING.MIN_RESIDENCE_YEARS
    );

    const jPub = evaluate(
      GOVERNANCE_CONFIG.JOB_POSTING.REQUIRE_PHONE,
      GOVERNANCE_CONFIG.JOB_POSTING.REQUIRE_COUNTRY,
      GOVERNANCE_CONFIG.JOB_POSTING.MIN_REPUTATION,
      GOVERNANCE_CONFIG.JOB_POSTING.MIN_RESIDENCE_YEARS
    );

    const hPub = evaluate(
      GOVERNANCE_CONFIG.HOUSING_POSTING.REQUIRE_PHONE,
      GOVERNANCE_CONFIG.HOUSING_POSTING.REQUIRE_COUNTRY,
      GOVERNANCE_CONFIG.HOUSING_POSTING.MIN_REPUTATION,
      GOVERNANCE_CONFIG.HOUSING_POSTING.MIN_RESIDENCE_YEARS
    );

    const mPub = evaluate(
      GOVERNANCE_CONFIG.MARKETPLACE_SELLING.REQUIRE_PHONE,
      GOVERNANCE_CONFIG.MARKETPLACE_SELLING.REQUIRE_COUNTRY,
      GOVERNANCE_CONFIG.MARKETPLACE_SELLING.MIN_REPUTATION,
      GOVERNANCE_CONFIG.MARKETPLACE_SELLING.MIN_RESIDENCE_YEARS
    );

    // The server's names (`TrustRequirement`), in sentence case since backend #131.
    return [
      {
        featureId: 'guides',
        name: 'Guide publishing',
        isUnlocked: gPub.isUnlocked,
        requirements: gPub.requirements,
      },
      {
        featureId: 'jobs',
        name: 'Job posting',
        isUnlocked: jPub.isUnlocked,
        requirements: jPub.requirements,
      },
      {
        featureId: 'housing',
        name: 'Housing listing',
        isUnlocked: hPub.isUnlocked,
        requirements: hPub.requirements,
      },
      {
        featureId: 'marketplace',
        name: 'Marketplace directory selling',
        isUnlocked: mPub.isUnlocked,
        requirements: mPub.requirements,
      },
    ];
  },

  /**
   * 8. Fraud Prevention - Anti Image Reuse Control
   * Flags uploads referencing already repeated image hashes.
   */
  detectImageReuse(imageUrl: string): { fraudTriggered: boolean; count: number } {
    if (!imageUrl) return { fraudTriggered: false, count: 0 };
    
    // Normalize or strip query parameters
    const cleanUrl = imageUrl.split('?')[0];
    
    const count = (uploadedImagesHistory[cleanUrl] || 0) + 1;
    uploadedImagesHistory[cleanUrl] = count;

    if (count > 3) {
      // Re-use of same photo reference > 3 times triggers verification alerts
      return { fraudTriggered: true, count };
    }

    return { fraudTriggered: false, count };
  },

  // ── `calculateRiskScore()` was here (removed, Remediation Wave N) ───────────
  //
  // It read four fields off the local store, added weights it made up — 25 for
  // an unapproved country verification, 15 for a second device, 30 for any spam
  // report, 20 if an audit line happened to contain the string "VPN" — capped
  // the sum at 100 and returned it as `RiskFactors`. `profile/trust-center.tsx`
  // rendered that number to the member under an "Admin view" label.
  //
  // **Its replacement is not another client computation; it is the server
  // declining to answer.** `ProfileQueries.cs:73` omits `riskScore` and
  // `riskLevel` from the trust profile unless the caller holds
  // `trust:verification:review`, on the stated grounds that a number the client
  // receives is a number the member can read. `hooks/trust` surfaces both as
  // nullable and `trust-center.tsx` renders the risk panel only when they are
  // present — so a member now sees nothing where they used to see a fabricated
  // 12/100, and staff see the figure the platform actually holds.
  //
  // Wave D-4 rewired the screen and left the method behind with no caller. It is
  // deleted rather than kept, because a scoring function sitting in a shipped
  // bundle is one import away from a second, disagreeing risk number — and the
  // one thing worse than a made-up score is two of them.
  //
  // `RiskLevel` and `RiskFactors` stay in `types/trust.ts`: they are the shape
  // the *server's* figures arrive in, and `hooks/trust` reads them.
};
