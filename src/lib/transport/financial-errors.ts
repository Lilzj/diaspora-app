// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Financial error model (Backend Phase B15)
//
// One mapping from "something went wrong" to "here is what the member should
// read and what the app should do next". Financial refusals are not
// interchangeable: `financial.wallet.insufficient_funds` is the member's to fix,
// `financial.account.restricted` is a support ticket, `financial.ledger.
// unbalanced` is a bug, and `financial.fraud.review` is a hold. B15 declares
// seventy-odd codes precisely so a client can tell them apart, and a client that
// collapsed them into "Payment failed" would be throwing that away.
//
// The three questions every caller asks are answered as fields rather than by
// re-inspecting the error at each call site:
//
//   isRetryable   — may the same request be sent again as-is?
//   isTerminal    — is the operation definitively over?
//   isIndeterminate — did the money possibly move anyway?
//
// The last one is the important one. A timeout on `POST /payment-intents/{id}/
// capture` is *not* a failure; it is an unknown, and §22 of the brief forbids
// reporting either outcome until the backend has been asked again. Errors with
// `isIndeterminate` drive the reconciliation path, never a failure screen.
// ─────────────────────────────────────────────────────────────────────────────

import axios from 'axios';
import type { Href } from 'expo-router';
import type { ProblemDocument } from '@/types/financial';

// ── The error codes B15 declares, verbatim ───────────────────────────────────

export const FinancialErrorCodes = {
  // Authorisation
  NotAuthenticated: 'financial.not_authenticated',
  Forbidden: 'financial.forbidden',

  // Financial identity
  AccountNotFound: 'financial.account.not_found',
  AccountExists: 'financial.account.already_exists',
  AccountRestricted: 'financial.account.restricted',
  AccountClosed: 'financial.account.closed',
  AccountImmutable: 'financial.account.immutable',
  AccountNotEligible: 'financial.account.not_eligible',

  // Wallets
  WalletNotFound: 'financial.wallet.not_found',
  WalletExists: 'financial.wallet.already_exists',
  WalletFrozen: 'financial.wallet.frozen',
  WalletClosed: 'financial.wallet.closed',
  WalletHasHeldFunds: 'financial.wallet.has_held_funds',
  InsufficientFunds: 'financial.wallet.insufficient_funds',

  // Money
  AmountInvalid: 'financial.amount.invalid',
  CurrencyInvalid: 'financial.currency.invalid',
  CurrencyMismatch: 'financial.currency.mismatch',
  CurrencyNotSupported: 'financial.currency.not_supported',

  // Ledger and transactions
  LedgerUnbalanced: 'financial.ledger.unbalanced',
  LedgerEmptyPosting: 'financial.ledger.empty_posting',
  TransactionNotFound: 'financial.transaction.not_found',
  TransactionNotPending: 'financial.transaction.not_pending',
  TransactionNotReversible: 'financial.transaction.not_reversible',
  TransactionDuplicate: 'financial.transaction.duplicate',

  // Payments
  PaymentIntentNotFound: 'financial.payment.not_found',
  PaymentIntentExpired: 'financial.payment.expired',
  PaymentTransitionInvalid: 'financial.payment.transition_invalid',
  PaymentAuthorizationFailed: 'financial.payment.authorization_failed',
  PaymentCaptureFailed: 'financial.payment.capture_failed',
  PaymentGatewayUnavailable: 'financial.payment.gateway_unavailable',
  PaymentGatewayUnknown: 'financial.payment.gateway_unknown',
  PaymentMethodUnsupported: 'financial.payment.method_unsupported',
  WebhookSignatureInvalid: 'financial.webhook.signature_invalid',
  WebhookUnrecognized: 'financial.webhook.unrecognized',

  // From one member's wallet into another's
  DirectPaymentSubjectNotFound: 'financial.direct_payment.subject_not_found',
  DirectPaymentOwnSubject: 'financial.direct_payment.own_subject',
  DirectPaymentNoPrice: 'financial.direct_payment.no_price',
  DirectPaymentNotNow: 'financial.direct_payment.not_now',
  DirectPaymentPlaceFirst: 'financial.direct_payment.place_first',
  DirectPaymentSubjectOver: 'financial.direct_payment.subject_over',
  DirectPaymentNoPlacesLeft: 'financial.direct_payment.no_places_left',
  DirectPaymentAlreadyPaid: 'financial.direct_payment.already_paid',
  DirectPaymentPriceChanged: 'financial.direct_payment.price_changed',
  DirectPaymentPayeeUnavailable: 'financial.direct_payment.payee_unavailable',
  DirectPaymentKeyReused: 'financial.direct_payment.key_reused',

  // What an organisation has
  OrganizationWalletNotFound: 'financial.organization_wallet.not_found',
  OrganizationWalletOwnerOnly: 'financial.organization_wallet.owner_only',
  OrganizationWalletSuspended: 'financial.organization_wallet.suspended',
  OrganizationWalletKeyReused: 'financial.organization_wallet.key_reused',

  // Refunds
  RefundNotAllowed: 'financial.refund.not_allowed',
  RefundExceedsCaptured: 'financial.refund.exceeds_captured',
  RefundRequestNotFound: 'financial.refund_request.not_found',
  RefundRequestExists: 'financial.refund_request.already_open',
  RefundRequestNotDecidable: 'financial.refund_request.not_decidable',
  RefundWindowClosed: 'financial.refund_request.window_closed',

  // Policy
  PolicyNotFound: 'financial.policy.not_found',
  PolicyDuplicate: 'financial.policy.duplicate',
  PolicyImmutable: 'financial.policy.immutable',
  PolicyUnresolved: 'financial.policy.unresolved',
  PolicyParameterMissing: 'financial.policy.parameter_missing',

  // Monetization catalogue
  ProductNotFound: 'financial.product.not_found',
  ProductDuplicate: 'financial.product.duplicate',
  ProductRetired: 'financial.product.retired',
  ProductNotEligible: 'financial.product.not_eligible',
  ProductSubjectMismatch: 'financial.product.subject_mismatch',
  PurchaseNotFound: 'financial.purchase.not_found',
  PurchaseAlreadySettled: 'financial.purchase.already_settled',

  // Placements
  PlacementNotFound: 'financial.placement.not_found',
  PlacementNotActive: 'financial.placement.not_active',
  PlacementDurationInvalid: 'financial.placement.duration_invalid',
  PlacementNotPausable: 'financial.placement.not_pausable',
  PlacementNotPaused: 'financial.placement.not_paused',
  PlacementHeldByModeration: 'financial.placement.held_by_moderation',
  PlacementNotRenewable: 'financial.placement.not_renewable',
  PlacementSubjectNotYours: 'financial.placement.subject_not_yours',
  PlacementSubjectNotLive: 'financial.placement.subject_not_live',
  PlacementSubjectOver: 'financial.placement.subject_over',

  // Subscriptions
  PlanNotFound: 'financial.plan.not_found',
  PlanDuplicate: 'financial.plan.duplicate',
  SubscriptionNotFound: 'financial.subscription.not_found',
  SubscriptionAlreadyActive: 'financial.subscription.already_active',
  SubscriptionNotCancellable: 'financial.subscription.not_cancellable',
  SubscriptionTrialUsed: 'financial.subscription.trial_used',

  // Promotions
  PromotionNotFound: 'financial.promotion.not_found',
  PromotionDuplicate: 'financial.promotion.duplicate',
  PromotionExpired: 'financial.promotion.expired',
  PromotionExhausted: 'financial.promotion.exhausted',
  PromotionNotApplicable: 'financial.promotion.not_applicable',
  PromotionAlreadyRedeemed: 'financial.promotion.already_redeemed',
  PromotionCountryRestricted: 'financial.promotion.country_restricted',
  PromotionOnAnotherOrder: 'financial.promotion.on_another_order',

  // Credit
  CreditGrantNotFound: 'financial.credit.not_found',
  CreditGrantRevoked: 'financial.credit.revoked',
  CreditGrantExpired: 'financial.credit.expired',

  // Giving
  CauseNotFound: 'financial.cause.not_found',
  CauseInactive: 'financial.cause.inactive',
  CauseDuplicate: 'financial.cause.duplicate',
  DonationNotFound: 'financial.donation.not_found',
  FundNotFound: 'financial.fund.not_found',
  FundInactive: 'financial.fund.inactive',
  FundDuplicate: 'financial.fund.duplicate',
  ContributionNotFound: 'financial.contribution.not_found',
  ContributionKindNotAccepted: 'financial.contribution.kind_not_accepted',
  ContributionAmountRequired: 'financial.contribution.amount_required',
  ContributionPledgeRequired: 'financial.contribution.pledge_required',

  // Paying for a community membership
  MembershipNotFound: 'financial.membership.not_found',
  MembershipPaymentAlreadyBound: 'financial.membership.payment_already_bound',
  MembershipAmountMismatch: 'financial.membership.amount_mismatch',
  MembershipNotPayable: 'financial.membership.not_payable',
  MembershipPaymentRefundAsked: 'financial.membership.refund_asked',

  // Fraud and rate limiting
  FraudRefused: 'financial.fraud.refused',
  FraudReview: 'financial.fraud.review',
  RateLimited: 'financial.rate_limited',

  // Declared unsupported, on purpose
  ConversionNotSupported: 'financial.conversion.not_supported',
  PayoutNotSupported: 'financial.payout.not_supported',
} as const;

export type FinancialErrorCode =
  (typeof FinancialErrorCodes)[keyof typeof FinancialErrorCodes];

/** The server wants a code from the member's phone first. Identity's own word, so not in the list above. */
const STEP_UP_REQUIRED = 'Identity.StepUp.Required';

/**
 * What the code is to confirm, in the server's word for it, when that is why it refused. Nothing was
 * done: with the code confirmed, the same request may be sent again. See `useStepUp`.
 */
export function stepUpScopeOf(cause: unknown): string | null {
  return cause instanceof FinancialError && cause.code === STEP_UP_REQUIRED ? (cause.stepUpScope ?? null) : null;
}

/**
 * The server refuses a payment for a membership: it is not what the membership costs, or the
 * membership is not to be paid for. Each ends that payment, so the next try has to start another.
 */
export function isMembershipPaymentRefusal(cause: unknown): cause is FinancialError {
  return cause instanceof FinancialError && MEMBERSHIP_PAYMENT_REFUSALS.has(cause.code ?? '');
}

/** A refusal, with what to do about it in the words of the page it is on. */
export function withHint(error: FinancialError, code: FinancialErrorCode, hint: string): FinancialError {
  return error.code === code ? new FinancialError({ ...error, message: error.message, hint }) : error;
}

/**
 * Two requests touched one wallet at the same moment, and this one came second. Nothing was done for
 * it, so the same request with the same key may be sent once more.
 */
export function isLostRace(cause: unknown): cause is FinancialError {
  return cause instanceof FinancialError && cause.code === 'Platform.Resource.ConcurrencyConflict';
}

const MEMBERSHIP_PAYMENT_REFUSALS = new Set<string>([
  FinancialErrorCodes.MembershipNotFound,
  FinancialErrorCodes.MembershipPaymentAlreadyBound,
  FinancialErrorCodes.MembershipAmountMismatch,
  FinancialErrorCodes.MembershipNotPayable,
  FinancialErrorCodes.MembershipPaymentRefundAsked,
]);

/** Where a failure came from, when the server never answered. */
export type FinancialFailureKind =
  | 'refused'          // the server answered and said no
  | 'unauthenticated'  // 401 — the session is over
  | 'forbidden'        // 403 — tier or permission
  | 'notFound'         // 404
  | 'conflict'         // 409 — usually a duplicate or a state race
  | 'validation'       // 400/422
  | 'rateLimited'      // 429
  | 'server'           // 5xx other than 503
  | 'unavailable'      // 503 / maintenance / circuit open
  | 'network'          // the request never reached anybody
  | 'timeout'          // it may have reached somebody
  | 'offline'          // the device knows it has no connection
  | 'unknown';

export interface FinancialErrorShape {
  kind: FinancialFailureKind;
  /** `financial.*` when the server named one. */
  code?: string;
  httpStatus?: number;
  /** A sentence to put in front of the member. Never contains an identifier. */
  message: string;
  /** A second line offering the next step, when there is one. */
  hint?: string;
  /** Whether re-sending the identical request is sane. */
  isRetryable: boolean;
  /** Whether the operation is definitively over. */
  isTerminal: boolean;
  /**
   * Whether money may have moved despite the error. Drives reconciliation
   * instead of a failure screen — §22's "Payment status is being confirmed".
   */
  isIndeterminate: boolean;
  /** Field-level messages from a 422, when the server sent them. */
  fieldErrors?: Record<string, string[]>;
  /**
   * Where the person goes to do something about it, as a button. Left out, a 403 offers Diaspora
   * verification, which is what a payment needs. `null` offers nothing.
   */
  step?: { label: string; href: Href } | null;
  /** What a code from the phone is to confirm, when the server asked for one. */
  stepUpScope?: string;
}

export class FinancialError extends Error implements FinancialErrorShape {
  readonly kind: FinancialFailureKind;
  readonly code?: string;
  readonly httpStatus?: number;
  readonly hint?: string;
  readonly isRetryable: boolean;
  readonly isTerminal: boolean;
  readonly isIndeterminate: boolean;
  readonly fieldErrors?: Record<string, string[]>;
  readonly step?: FinancialErrorShape['step'];
  readonly stepUpScope?: string;

  constructor(shape: FinancialErrorShape) {
    super(shape.message);
    this.name = 'FinancialError';
    this.kind = shape.kind;
    this.code = shape.code;
    this.httpStatus = shape.httpStatus;
    this.hint = shape.hint;
    this.isRetryable = shape.isRetryable;
    this.isTerminal = shape.isTerminal;
    this.isIndeterminate = shape.isIndeterminate;
    this.fieldErrors = shape.fieldErrors;
    this.step = shape.step;
    this.stepUpScope = shape.stepUpScope;
  }
}

// ── Per-code copy ────────────────────────────────────────────────────────────

interface CodeCopy {
  message: string;
  hint?: string;
  retryable?: boolean;
  terminal?: boolean;
}

/**
 * What each refusal says to the person holding the phone.
 *
 * Codes absent from this table fall through to a message derived from the HTTP
 * status. That is deliberate: a deployment ahead of the app in the store can
 * return a code this build has never seen, and the honest response is a generic
 * sentence rather than a blank screen.
 */
const CODE_COPY: Record<string, CodeCopy> = {
  // Seen only where a page does not ask for the code itself.
  [STEP_UP_REQUIRED]: {
    message: 'This needs a code from your phone.',
    hint: 'Nothing was changed.',
  },
  [FinancialErrorCodes.NotAuthenticated]: {
    message: 'Your session has ended.',
    hint: 'Sign in again to see your wallet.',
    terminal: true,
  },
  [FinancialErrorCodes.Forbidden]: {
    message: 'This action is not available on your account.',
    hint: 'Completing Diaspora verification unlocks payments.',
    terminal: true,
  },
  [FinancialErrorCodes.AccountNotFound]: {
    message: 'You do not have a Diaspora wallet yet.',
    hint: 'One opens the first time money reaches you. Verification is only needed to move it out.',
    terminal: true,
  },
  [FinancialErrorCodes.AccountRestricted]: {
    message: 'Your account is under review, so payments are paused.',
    hint: 'You can still see your balance and history. Support can tell you more.',
    terminal: true,
  },
  [FinancialErrorCodes.AccountClosed]: {
    message: 'This financial account is closed.',
    terminal: true,
  },
  [FinancialErrorCodes.AccountNotEligible]: {
    message: 'Your account cannot make this payment yet.',
    hint: 'Verification has to be approved before money can move.',
    terminal: true,
  },
  [FinancialErrorCodes.WalletNotFound]: {
    message: 'That wallet could not be found.',
    terminal: true,
  },
  [FinancialErrorCodes.WalletFrozen]: {
    message: 'Your wallet is frozen, so it cannot send money.',
    hint: 'Money can still arrive. Contact support to have the freeze reviewed.',
    terminal: true,
  },
  [FinancialErrorCodes.WalletClosed]: {
    message: 'This wallet is closed.',
    terminal: true,
  },
  [FinancialErrorCodes.InsufficientFunds]: {
    message: 'There is not enough in your wallet for this.',
    hint: 'Choose another payment method to continue.',
    terminal: true,
  },
  [FinancialErrorCodes.AmountInvalid]: {
    message: 'That amount cannot be used.',
    hint: 'Enter an amount greater than zero.',
  },
  [FinancialErrorCodes.CurrencyMismatch]: {
    message: 'The currencies do not match.',
    hint: 'Diaspora never converts between currencies.',
    terminal: true,
  },
  [FinancialErrorCodes.CurrencyNotSupported]: {
    message: 'That currency is not accepted here.',
    terminal: true,
  },
  [FinancialErrorCodes.ConversionNotSupported]: {
    message: 'Diaspora does not convert between currencies.',
    hint: 'Pay in the currency the price is listed in.',
    terminal: true,
  },
  [FinancialErrorCodes.PayoutNotSupported]: {
    message: 'Withdrawals are not available on Diaspora yet.',
    // Not "can be spent on the platform": what wallet credit may be used for
    // is decision D-7 (rewards alignment), not something an error hint decides.
    hint: 'Your balance stays in your wallet.',
    terminal: true,
  },
  [FinancialErrorCodes.TransactionDuplicate]: {
    message: 'This has already been submitted.',
    hint: 'We are showing you the original — you have not been charged twice.',
    terminal: true,
  },
  [FinancialErrorCodes.PaymentIntentNotFound]: {
    message: 'That payment could not be found.',
    terminal: true,
  },
  [FinancialErrorCodes.PaymentIntentExpired]: {
    message: 'This payment took too long and has expired.',
    hint: 'Start it again — nothing was charged.',
    terminal: true,
  },
  [FinancialErrorCodes.PaymentTransitionInvalid]: {
    message: 'This payment has already moved on.',
    hint: 'Refreshing will show you where it stands now.',
    terminal: true,
  },
  [FinancialErrorCodes.PaymentAuthorizationFailed]: {
    message: 'Your payment was not authorised.',
    hint: 'Try a different payment method.',
  },
  [FinancialErrorCodes.PaymentCaptureFailed]: {
    message: 'The payment could not be completed.',
    hint: 'We are checking with the payment provider.',
  },
  [FinancialErrorCodes.PaymentGatewayUnavailable]: {
    message: 'The payment provider is not responding.',
    hint: 'Nothing has been charged. Try again shortly.',
    retryable: true,
  },
  [FinancialErrorCodes.PaymentGatewayUnknown]: {
    message: 'No payment provider is configured for this deployment.',
    hint: 'This is a setup problem rather than something you can fix.',
    terminal: true,
  },
  [FinancialErrorCodes.PaymentMethodUnsupported]: {
    message: 'That payment method is not available here.',
    hint: 'Pick another method to continue.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundNotAllowed]: {
    message: 'This payment cannot be refunded.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundExceedsCaptured]: {
    message: 'That is more than was actually paid.',
    terminal: true,
  },
  // Each of these is said before any money moves.
  [FinancialErrorCodes.DirectPaymentSubjectNotFound]: {
    message: 'This is not here any more.',
    hint: 'You have not been charged.',
    terminal: true,
  },
  [FinancialErrorCodes.OrganizationWalletNotFound]: {
    message: 'There is nothing here for you to see.',
    hint: 'Only the owners and administrators of an organisation see its wallet.',
    terminal: true,
  },
  [FinancialErrorCodes.OrganizationWalletOwnerOnly]: {
    message: 'Only an owner can take money out of this wallet.',
    hint: 'Nothing was moved.',
    terminal: true,
  },
  [FinancialErrorCodes.OrganizationWalletSuspended]: {
    message: 'Money cannot be taken out while the organisation is suspended.',
    hint: 'Nothing was moved. The money stays in the wallet.',
    terminal: true,
  },
  [FinancialErrorCodes.OrganizationWalletKeyReused]: {
    message: 'This could not be sent.',
    hint: 'Nothing was moved. Go back and start again.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentOwnSubject]: {
    message: 'This is yours, so there is nobody to pay.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentNoPrice]: {
    message: 'This has no price that you can pay here.',
    hint: 'Message whoever offers it to agree on one.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentNotNow]: {
    message: 'This cannot be paid for at the moment.',
    hint: 'You have not been charged. Try again later.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentPlaceFirst]: {
    message: 'You need a place first.',
    hint: 'You have not been charged. Say that you are going, then pay.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentSubjectOver]: {
    message: 'This is not on offer any more.',
    hint: 'You have not been charged.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentNoPlacesLeft]: {
    message: 'Somebody else has paid for this already.',
    hint: 'You have not been charged.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentAlreadyPaid]: {
    message: 'You have paid for this already.',
    hint: 'You have not been charged again.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentPriceChanged]: {
    message: 'The price has changed.',
    hint: 'You have not been charged. Check the new price before you pay.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentPayeeUnavailable]: {
    message: 'Whoever offers this cannot be paid here at the moment.',
    hint: 'You have not been charged. Message them to agree on another way.',
    terminal: true,
  },
  [FinancialErrorCodes.DirectPaymentKeyReused]: {
    message: 'That did not go through.',
    hint: 'You have not been charged. Close this page and try again.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundRequestNotFound]: {
    message: 'That request could not be found.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundRequestExists]: {
    message: 'You have asked for this money back already.',
    hint: 'We will tell you as soon as it is decided.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundRequestNotDecidable]: {
    message: 'This request has been answered already.',
    hint: 'Refresh to see the answer.',
    terminal: true,
  },
  [FinancialErrorCodes.RefundWindowClosed]: {
    message: 'It is too late to ask for this money back here.',
    hint: 'Contact support and tell them what happened.',
    terminal: true,
  },
  [FinancialErrorCodes.PolicyUnresolved]: {
    message: 'We could not work out the price for this.',
    hint: 'Nothing has been charged. Please try again later.',
  },
  [FinancialErrorCodes.ProductNotFound]: {
    message: 'That option is no longer available.',
    terminal: true,
  },
  [FinancialErrorCodes.ProductRetired]: {
    message: 'That option has been withdrawn.',
    terminal: true,
  },
  [FinancialErrorCodes.ProductNotEligible]: {
    message: 'You cannot buy this yet.',
    hint: 'The listing explains what unlocks it.',
    terminal: true,
  },
  [FinancialErrorCodes.ProductSubjectMismatch]: {
    message: 'That option does not apply to this item.',
    terminal: true,
  },
  [FinancialErrorCodes.PurchaseAlreadySettled]: {
    message: 'This purchase is already complete.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementNotActive]: {
    message: 'That promotion is not running.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementDurationInvalid]: {
    message: 'This promotion has no end date, so there are no days to add.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementNotPausable]: {
    message: 'Only a promotion that is running can be paused.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementNotPaused]: {
    message: 'This promotion is not paused.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementHeldByModeration]: {
    message: 'This promotion is paused while our team looks at what it promotes.',
    hint: 'You will hear from us once that is decided.',
    terminal: true,
  },
  // One code for one that is not paid for yet, one that has ended and a product that does something else.
  [FinancialErrorCodes.PlacementNotRenewable]: {
    message: 'You cannot add days to this promotion.',
    hint: 'It has to be paid for and not have ended. If it has ended, buy a new one.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementSubjectNotYours]: {
    message: 'You can only promote something you look after.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementSubjectNotLive]: {
    message: 'People cannot find this at the moment.',
    hint: 'You can promote it as soon as they can.',
    terminal: true,
  },
  [FinancialErrorCodes.PlacementSubjectOver]: {
    message: 'This is over, so there is nothing left to promote.',
    terminal: true,
  },
  [FinancialErrorCodes.SubscriptionAlreadyActive]: {
    message: 'You already have an active plan.',
    terminal: true,
  },
  [FinancialErrorCodes.SubscriptionTrialUsed]: {
    message: 'You have used the trial for this plan before.',
    hint: 'You can still subscribe without a trial.',
    terminal: true,
  },
  [FinancialErrorCodes.SubscriptionNotCancellable]: {
    message: 'This plan cannot be cancelled right now.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionNotFound]: {
    message: 'That code was not recognised.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionExpired]: {
    message: 'That code has expired.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionExhausted]: {
    message: 'That code has been fully used.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionNotApplicable]: {
    message: 'That code does not apply to this purchase.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionAlreadyRedeemed]: {
    message: 'You have already used that code.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionCountryRestricted]: {
    message: 'That code is not valid in your country.',
    terminal: true,
  },
  [FinancialErrorCodes.PromotionOnAnotherOrder]: {
    message: 'That code is on an order you have not paid for yet.',
    hint: 'Pay for that one, or stop it, and the code is free again.',
    terminal: true,
  },
  [FinancialErrorCodes.CauseNotFound]: {
    message: 'That cause could not be found.',
    terminal: true,
  },
  [FinancialErrorCodes.CauseInactive]: {
    message: 'That cause is no longer accepting support.',
    terminal: true,
  },
  [FinancialErrorCodes.FundInactive]: {
    message: 'That fund is closed.',
    terminal: true,
  },
  [FinancialErrorCodes.ContributionKindNotAccepted]: {
    message: 'This fund does not accept that kind of support.',
    hint: 'The fund lists what it needs.',
    terminal: true,
  },
  [FinancialErrorCodes.ContributionAmountRequired]: {
    message: 'Enter an amount to give.',
  },
  [FinancialErrorCodes.ContributionPledgeRequired]: {
    message: 'Say how much you are pledging.',
    hint: 'For example, 6 hours or 3 boxes.',
  },
  // "Not charged" is true of these until the money is taken. After that, the checkout says so itself.
  [FinancialErrorCodes.MembershipNotFound]: {
    message: 'We could not find that membership.',
    hint: 'You have not been charged.',
    terminal: true,
  },
  [FinancialErrorCodes.MembershipPaymentAlreadyBound]: {
    message: 'This membership is not waiting for a payment.',
    hint: 'You have not been charged.',
    terminal: true,
  },
  [FinancialErrorCodes.MembershipAmountMismatch]: {
    message: 'The price of this membership has changed.',
    hint: 'You have not been charged. Check the new price before you pay.',
    terminal: true,
  },
  [FinancialErrorCodes.MembershipNotPayable]: {
    message: 'This membership cannot be paid for at the moment.',
    hint: 'You have not been charged. The organisation can tell you more.',
    terminal: true,
  },
  [FinancialErrorCodes.MembershipPaymentRefundAsked]: {
    message: 'We have asked our team to return this payment.',
    hint: 'It cannot pay for the membership. Start a new payment instead.',
    terminal: true,
  },
  'communities.membership.renewed-by-paying': {
    message: 'This membership has a price now.',
    hint: 'Pay for it to renew it.',
    terminal: true,
  },
  [FinancialErrorCodes.FraudRefused]: {
    message: 'This payment was stopped by our security checks.',
    hint: 'Nothing was charged. Contact support if you think this is wrong.',
    terminal: true,
  },
  [FinancialErrorCodes.FraudReview]: {
    message: 'This payment is being reviewed.',
    hint: 'We will let you know as soon as the review finishes.',
    terminal: true,
  },
  [FinancialErrorCodes.RateLimited]: {
    message: 'Too many attempts in a short time.',
    hint: 'Wait a moment and try again.',
    retryable: true,
  },
  [FinancialErrorCodes.LedgerUnbalanced]: {
    message: 'Something went wrong on our side and nothing was charged.',
    hint: 'Please try again. If it keeps happening, contact support.',
  },
};

// ── Classification ───────────────────────────────────────────────────────────

/** Whether a *method* is safe to have possibly executed twice. */
/** What a refusal says to the person, for an answer that carries the code of one without being an error. */
export function refusalWords(code: string | null | undefined): string | null {
  const copy = code ? CODE_COPY[code] : undefined;
  return copy ? [copy.message, copy.hint].filter(Boolean).join(' ') : null;
}

export type RequestSafety = 'read' | 'mutating';

/**
 * Turns anything thrown by the API layer into a `FinancialError`.
 *
 * `safety` decides how an unanswered request is classified. A read that times
 * out is a retry; a mutation that times out is an *unknown outcome*, and this
 * function is where that distinction is made rather than at forty call sites.
 */
export function toFinancialError(
  cause: unknown,
  safety: RequestSafety = 'read'
): FinancialError {
  if (cause instanceof FinancialError) return cause;

  const mutating = safety === 'mutating';

  if (axios.isAxiosError(cause)) {
    const status = cause.response?.status;
    const problem = extractProblem(cause.response?.data);

    // No response at all: the request may or may not have arrived.
    if (!cause.response) {
      const timedOut = cause.code === 'ECONNABORTED' || cause.code === 'ETIMEDOUT';
      return new FinancialError({
        kind: timedOut ? 'timeout' : 'network',
        message: timedOut
          ? mutating
            ? 'We did not hear back in time.'
            : 'That took too long.'
          : 'No connection.',
        hint: mutating
          ? 'We are checking whether it went through. Do not try again yet.'
          : 'Check your connection and pull down to refresh.',
        isRetryable: !mutating,
        isTerminal: false,
        // A mutation with no answer is the textbook indeterminate case.
        isIndeterminate: mutating,
      });
    }

    return fromStatusAndCode(status, problem, mutating);
  }

  if (cause instanceof Error) {
    return new FinancialError({
      kind: 'unknown',
      message: 'Something went wrong.',
      hint: 'Please try again.',
      isRetryable: !mutating,
      isTerminal: false,
      isIndeterminate: false,
    });
  }

  return new FinancialError({
    kind: 'unknown',
    message: 'Something went wrong.',
    isRetryable: false,
    isTerminal: false,
    isIndeterminate: false,
  });
}

function extractProblem(body: unknown): ProblemDocument | undefined {
  if (!body || typeof body !== 'object') return undefined;
  return body as ProblemDocument;
}

function fromStatusAndCode(
  status: number | undefined,
  problem: ProblemDocument | undefined,
  mutating: boolean
): FinancialError {
  // `code`, not `errorCode`. The platform writes the field in one place —
  // `PlatformProblem.Enrich`, `problem.Extensions["code"] = code` — and nothing
  // anywhere has ever written `errorCode`. So this lookup missed every time and
  // every one of the entries below was unreachable: each error fell through to
  // the generic copy for its status, which is how a wallet with no account and
  // a payment refused by the bank read identically.
  const code = typeof problem?.code === 'string' ? problem.code : undefined;
  const copy = code ? CODE_COPY[code] : undefined;
  const fieldErrors = problem?.errors;

  const kind = kindForStatus(status);

  // A 5xx or 503 on a mutation is the second indeterminate case: the server may
  // have committed the transaction and failed on the way back out.
  const indeterminate = mutating && (kind === 'server' || kind === 'unavailable');

  if (copy) {
    return new FinancialError({
      kind,
      code,
      httpStatus: status,
      message: copy.message,
      hint: copy.hint,
      isRetryable: copy.retryable ?? (!mutating && retryableStatus(status)),
      isTerminal: copy.terminal ?? false,
      isIndeterminate: indeterminate,
      fieldErrors,
      ...(code === STEP_UP_REQUIRED && {
        // Being verified does not help here, so the button for it stays away.
        step: null,
        stepUpScope: typeof problem?.stepUpScope === 'string' ? problem.stepUpScope : undefined,
      }),
    });
  }

  const fallback = FALLBACK_COPY[kind];
  return new FinancialError({
    kind,
    code,
    httpStatus: status,
    // A validation problem's `detail` is written for a person; other statuses'
    // details are written for an operator and are not shown.
    message: kind === 'validation' && typeof problem?.detail === 'string'
      ? problem.detail
      : fallback.message,
    hint: fallback.hint,
    isRetryable: retryableStatus(status) && !mutating,
    isTerminal: fallback.terminal ?? false,
    isIndeterminate: indeterminate,
    fieldErrors,
  });
}

function kindForStatus(status: number | undefined): FinancialFailureKind {
  switch (status) {
    case 400:
    case 422:
      return 'validation';
    case 401:
      return 'unauthenticated';
    case 403:
      return 'forbidden';
    case 404:
      return 'notFound';
    case 409:
      return 'conflict';
    case 429:
      return 'rateLimited';
    case 503:
      return 'unavailable';
    default:
      if (status && status >= 500) return 'server';
      if (status && status >= 400) return 'refused';
      return 'unknown';
  }
}

function retryableStatus(status: number | undefined): boolean {
  if (!status) return true;
  return status === 429 || status === 503 || status >= 500;
}

const FALLBACK_COPY: Record<FinancialFailureKind, CodeCopy> = {
  refused: { message: 'That request was refused.' },
  unauthenticated: {
    message: 'Your session has ended.',
    hint: 'Sign in again to continue.',
    terminal: true,
  },
  forbidden: {
    message: 'This is not available on your account.',
    hint: 'Completing Diaspora verification unlocks payments.',
    terminal: true,
  },
  notFound: { message: 'We could not find that.', terminal: true },
  conflict: {
    message: 'This has already been handled.',
    hint: 'Refresh to see where it stands.',
    terminal: true,
  },
  validation: { message: 'Please check what you entered.' },
  rateLimited: {
    message: 'Too many attempts in a short time.',
    hint: 'Wait a moment and try again.',
    retryable: true,
  },
  server: {
    message: 'Something went wrong on our side.',
    hint: 'Please try again shortly.',
    retryable: true,
  },
  unavailable: {
    message: 'Payments are briefly unavailable.',
    hint: 'We are working on it. Try again in a few minutes.',
    retryable: true,
  },
  network: {
    message: 'No connection.',
    hint: 'Check your connection and try again.',
    retryable: true,
  },
  timeout: { message: 'That took too long.', retryable: true },
  offline: {
    message: 'You are offline.',
    hint: 'Payments need a connection. Your balance below may be out of date.',
  },
  unknown: { message: 'Something went wrong.', retryable: true },
};

/** The error a screen shows when a financial action is attempted with no connection. */
export function offlineError(action: string): FinancialError {
  return new FinancialError({
    kind: 'offline',
    message: 'You are offline.',
    hint: `${action} needs a connection. Nothing has been sent.`,
    isRetryable: false,
    isTerminal: false,
    isIndeterminate: false,
  });
}

/**
 * Whether TanStack Query should retry this failure automatically.
 *
 * Reads retry; mutations never do. A financial mutation that retried itself
 * would be the client deciding to send money twice, and the fact that B15
 * indexes idempotency keys uniquely is a safety net rather than a licence.
 */
export function shouldRetryQuery(failureCount: number, cause: unknown): boolean {
  if (failureCount >= 2) return false;
  const error = cause instanceof FinancialError ? cause : toFinancialError(cause, 'read');
  return error.isRetryable && !error.isTerminal;
}
