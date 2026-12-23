/**
 * The two drafts, as the app last had them.
 *
 * Shown only where the server has no texts of its own: one from before 23 Dec 2026. Every other
 * server sends them (`legal-api.ts`), and a change to a text is made there. **Do not edit these.**
 * They are the first two versions on the server, word for word, and a version does not change.
 *
 * Written against what the app does, not from a template. Diaspora does not hold the money that
 * changes hands between members, so the Terms do not describe an escrow. The rewards checks (D-13)
 * are in the Privacy Policy, and `privacy-notice.test.tsx` holds each sentence about them to what
 * the code does.
 */
import type { LegalText } from '@/lib/api/legal-api';

const KEPT_DRAFTS: readonly LegalText[] = [
  {
    document: 'terms',
    title: 'Terms of Service',
    version: '2026-10-07',
    appliesFrom: '2026-10-07',
    isDraft: true,
    introduction:
      'These terms explain what Diaspora does, what it does not do, and what we each owe the other. They are written to be read.',
    sections: [
      {
        heading: 'Who this agreement is between',
        paragraphs: [
          'These terms are between you and Diaspora Platform Ltd, a company registered in England and Wales. "Diaspora", "we" and "us" mean that company. "You" means the person using the app.',
          'By creating an account you accept these terms. If you do not accept them, do not create an account.',
        ],
      },
      {
        heading: 'What Diaspora is',
        paragraphs: [
          'Diaspora is a directory and a noticeboard for people living away from where they are from. Members publish guides, list rooms, advertise jobs, offer services and sell items. Other members read those listings and get in touch.',
          'We are not a party to what happens next. When you rent a room, take a job, buy an item or hire a provider through Diaspora, that agreement is between you and the other member.',
          'We do not verify that a listing is accurate, that a room exists, or that a job is real. We verify identity and residency where a member asks us to, and we show you what we have verified — nothing more.',
        ],
      },
      {
        heading: 'Your account',
        paragraphs: [
          'You must be 18 or over. One person, one account. You are responsible for what happens under your account, including anything published from it.',
          'Keep your sign-in details to yourself. Tell us promptly if you think somebody else has access.',
          'We may suspend or close an account that breaks these terms or the Community Guidelines. Where we do, we will tell you why and you can appeal.',
        ],
      },
      {
        heading: 'What you publish',
        paragraphs: [
          'You keep ownership of everything you publish. You give us permission to show it inside Diaspora, and to include it in search results and recommendations within the app.',
          'You must have the right to publish what you publish. Do not post other people’s photographs, text or documents as your own.',
          'Do not publish anything that is unlawful, misleading, discriminatory, or that puts somebody at risk. The Community Guidelines set this out in plain terms and form part of these terms.',
          'We may remove anything that breaks these rules, and we will tell you when we do.',
        ],
      },
      {
        heading: 'Money',
        paragraphs: [
          'Diaspora charges for two things: subscriptions, and promoting a listing. Those payments are to us and are described at the point you make them.',
          'When you pay another member, the money goes straight to them. Cash, or any payment made outside the app, is between you and them: Diaspora never sees it and cannot recover it. A Pay button in the app sends your payment through our payment provider directly to the other member. We do not hold it for you, and we do not release it when the item arrives or the room is ready.',
          'Only pay someone you know or trust. Check their trust level, and follow the guidance in “Trading safely” in the app.',
          '• Refunds for subscriptions and promotions follow the refund window shown on the payment.',
          '• If something goes wrong with a payment made in the app, report it. Our staff will review it and may refund it. We do not guarantee a refund, and a payment the other member has already withdrawn may not be recoverable.',
          '• Any other dispute with a member is between you and them. We can share what we hold about a listing if a court or the police ask us properly.',
        ],
      },
      {
        heading: 'Points and rewards',
        paragraphs: [
          'Points are earned for contributing — publishing a guide, writing a review, volunteering time. They have no cash value in themselves and are not property.',
          'Where points can be converted, the rate and the minimum are shown before you convert, and are set by us. We can change them, and we will say so before a change takes effect.',
          'We may remove points earned through activity that breaks these terms.',
        ],
      },
      {
        heading: 'Ending this agreement',
        paragraphs: [
          'You can close your account at any time from Settings. Closing an account does not automatically delete what you published — ask us if you want that too, and we will explain what we can remove.',
          'We can end this agreement if you break these terms, or with reasonable notice if we stop operating the service.',
        ],
      },
      {
        heading: 'Our responsibility, and its limits',
        paragraphs: [
          'We will provide the service with reasonable skill and care. We do not promise it will always be available or free of faults.',
          'We are not responsible for what other members do, for the accuracy of what they publish, or for anything that happens between you and them offline.',
          'Nothing here limits liability for death or personal injury caused by our negligence, for fraud, or for anything else that cannot be limited by law.',
        ],
      },
      {
        heading: 'Changes, and which law applies',
        paragraphs: [
          'We may change these terms. Where a change materially affects you, we will tell you in the app before it takes effect.',
          'These terms are governed by the law of England and Wales, and the courts of England and Wales have jurisdiction.',
        ],
      },
    ],
  },
  {
    document: 'privacy',
    title: 'Privacy Policy',
    version: '2026-10-27',
    appliesFrom: '2026-10-27',
    isDraft: true,
    introduction:
      'This explains what Diaspora knows about you, why, who else sees it, and what you can do about it.',
    sections: [
      {
        heading: 'Who is responsible for your data',
        paragraphs: [
          'Diaspora Platform Ltd, registered in England and Wales, is the controller of the personal data described here.',
        ],
      },
      {
        heading: 'What we collect',
        paragraphs: [
          'What you give us: your name, phone number, email address, the country you are from and the place you live now, and anything you choose to put on your profile.',
          'What you publish: guides, updates, listings, reviews, messages to other members, and the organisations you belong to.',
          'Verification: documents and checks you submit to prove identity or residency, and the outcome of those checks.',
          'Payments: what you paid us for, when, the method type, and the reference. We do not store your full card number — that stays with our payment processor.',
          'Where you are: an approximate location, so the app can show what is near you. You choose whether to share precise location, and you can change or clear it at any time from the location banner.',
          'How you use the app: which screens you open and which features you use, so we can tell what is worth building.',
          'Your devices: when you sign in, the app sends an identifier it made up at random the first time it ran on that device, with the device’s name and type. It is not read from your device’s hardware, and other apps cannot see it. Settings → Devices & sessions shows where you are signed in.',
        ],
      },
      {
        heading: 'What we do with it',
        paragraphs: [
          '• To run the service — show you listings near you, deliver your messages, take payment for a subscription.',
          '• To keep people safe — verify identity, investigate reports, act on moderation decisions.',
          '• To keep rewards fair — notice when one person may be running several accounts, or when an account shows signs of fraud, so that a person can look before points are converted.',
          '• To meet legal obligations — keep records of payments, respond to lawful requests.',
          '• To improve the app — understand which features are used, in aggregate.',
          'We do not sell your personal data, and we do not use your messages to target advertising.',
        ],
      },
      {
        heading: 'Who else sees it',
        paragraphs: [
          'Other members see what you publish and what your privacy settings allow. Your verification badges are visible; the documents behind them are not.',
          'Our processors — hosting, payments, identity checks, messaging delivery — see only what they need to do their part, under contract.',
          'Authorities, where we are legally required to disclose something. We will tell you unless we are prohibited from doing so.',
        ],
      },
      {
        heading: 'Checks that keep rewards fair',
        paragraphs: [
          'Some things we notice automatically. None of them takes anything from you: they pause something until a person on our team has looked.',
          '• If a device you sign in on is already used by another Diaspora account, we hold your reward points. They keep building up, but cannot be converted until we have reviewed them, and if you joined through someone’s referral, that referral waits for the same review. We only record how many other accounts use the device. We never tell you who they are, or tell them about you.',
          '• If we reject a verification because the evidence looked false, and reports against three different things you published are upheld within a week, we pause new guides and job, housing and marketplace listings, and hold your reward points, while we review your account.',
          'A person reviews every hold. You can ask for a review at any time: from the points screen, or under Settings → Appeals.',
        ],
      },
      {
        heading: 'How long we keep it',
        paragraphs: [
          'Your account data, for as long as your account is open.',
          'Payment records, for as long as tax and accounting law requires — usually six years.',
          'Verification documents, only as long as needed to complete the check and to evidence that it happened.',
          'Evidence used for the checks that keep rewards fair — a rejected verification, an upheld report — for 30 days, then it is deleted. A record of any hold, and of our decision on it, is kept with your points history.',
          'When you close your account we remove or anonymise what we no longer need. Some things survive: a payment record, and content other members have relied on.',
        ],
      },
      {
        heading: 'Your rights',
        paragraphs: [
          'You can ask us for a copy of your data, to correct it, to delete it, to restrict how we use it, or to object to a particular use. You can also ask us to hand it to another service.',
          'Most of this is available directly in the app: Settings has your privacy controls, your devices and sessions, and the log of changes to your account.',
          'If you think we have handled your data badly, tell us first through Help & Support. You can also complain to the Information Commissioner’s Office.',
        ],
      },
      {
        heading: 'Where your data is',
        paragraphs: [
          'Primarily in the United Kingdom and the European Economic Area. Where a processor is elsewhere, the transfer is covered by an approved safeguard.',
        ],
      },
      {
        heading: 'Changes',
        paragraphs: [
          'When this policy changes in a way that matters to you, we will tell you in the app before the change takes effect rather than quietly replacing the page.',
        ],
      },
    ],
  },
];

export function keptDraft(document: string): LegalText | undefined {
  return KEPT_DRAFTS.find((draft) => draft.document === document);
}
