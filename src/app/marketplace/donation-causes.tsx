import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { router } from 'expo-router';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { Icon, type IconName } from '@/components/Icon';
import { Input } from '@/components/Input';
import { StatusPill, type StatusTone } from '@/components/StatusPill';
import { FilterChips } from '@/components/Chip';
import { ModalScreen } from '@/components/overlays/AppModal';
import { ConversationHub } from '@/lib/transport/conversation-hub';

// B15 — `GET /donations/causes` replaces this screen's `MOCK_CAUSES`.
import { useDonationCauses } from '@/hooks/financial';
import { FinancialErrorInline } from '@/components/financial';
import { ListState } from '@/components/ListState';
import { useLocationStore } from '@/store/location';
import type { DonationCause } from '@/types/financial';
import type { FinancialError } from '@/lib/transport/financial-errors';
import { palettes } from '@/design-system';
import { Card } from '@/components/Card';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

const SUPPORT_TYPES = ['Monetary', 'Goods / Items', 'Volunteer Service', 'Professional Skills', 'Food & Supplies'];

const ALL_CAUSES = 'all';
const FILTER_OPTIONS = [
  { value: ALL_CAUSES, label: 'All causes' },
  ...SUPPORT_TYPES.map((type) => ({ value: type, label: type })),
];

/**
 * B15 serves this screen now.
 *
 * The backend's own alignment report put it plainly: *"GET /donations/causes
 * replaces MOCK_CAUSES. The mock's shape was the specification, so the swap is
 * a data-source change rather than a redesign."* Every field this screen
 * renders has a counterpart on `DonationCauseResponse`, because the backend
 * took them from here.
 *
 * The one field with no backend counterpart is `icon`. B15 serves a
 * `mediaReference` — a Media handle, never a URL — and an icon is a display
 * decision the platform correctly refused to make. It is derived from the
 * urgency and the kinds of support a cause accepts, so it stays stable per
 * cause without the backend having to hold a picture for it.
 */
function iconForCause(cause: DonationCause): IconName {
  if (cause.acceptedKinds.includes('Supplies')) return 'restaurant-outline';
  if (cause.acceptedKinds.includes('ProfessionalSkills')) return 'scale-outline';
  if (cause.acceptedKinds.includes('Goods')) return 'shirt-outline';
  if (cause.acceptedKinds.includes('VolunteerService')) return 'people-outline';
  if (cause.urgency === 'Urgent') return 'alert-circle-outline';
  return 'school-outline';
}

/** `ContributionKind` → the five support types this screen has always shown. */
const KIND_TO_SUPPORT_TYPE: Record<string, string> = {
  Monetary: 'Monetary',
  Goods: 'Goods / Items',
  VolunteerService: 'Volunteer Service',
  ProfessionalSkills: 'Professional Skills',
  Supplies: 'Food & Supplies',
};

/** The backend's cause, in the shape this screen already renders. */
interface CauseView {
  id: string;
  code: string;
  title: string;
  description: string;
  organizer: string;
  organizerType: string;
  supportTypes: string[];
  acceptsMoney: boolean;
  location: string;
  contactPhone: string | null;
  contactWhatsapp: string | null;
  isVerified: boolean;
  urgency: string;
  icon: IconName;
  supportersCount: number;
  /**
   * The member behind this cause, when there is one.
   *
   * **A cause is not a person.** This screen sent the *cause's* identifier as a
   * conversation's recipient, so the thread was addressed to something nobody
   * could answer. A cause raised for a `Member` has somebody behind it — the
   * beneficiary. One for an `Organization`, a `Community`, a `Fund` or the
   * `Platform` does not, and the honest answer there is not to offer the
   * button.
   */
  messageableUserId: string | null;
}

function toCauseView(cause: DonationCause): CauseView {
  return {
    id: cause.causeId,
    code: cause.code,
    title: cause.title,
    description: cause.description,
    organizer: cause.organizerName,
    // `BeneficiaryType.Organization` / `.Member`, mapped back to the words this
    // screen has always used — which is where the backend got them from.
    organizerType: cause.beneficiaryType === 'Organization' ? 'Organisation' : 'Individual',
    supportTypes: cause.acceptedKinds.map((kind) => KIND_TO_SUPPORT_TYPE[kind] ?? kind),
    acceptsMoney: cause.acceptedKinds.includes('Monetary'),
    location: cause.locationLabel ?? '',
    contactPhone: cause.contactPhone ?? null,
    contactWhatsapp: cause.contactWhatsapp ?? null,
    isVerified: cause.isVerified,
    urgency: cause.urgency,
    icon: iconForCause(cause),
    supportersCount: cause.supporterCount,
    // Only a member's cause has somebody to write to. `beneficiaryId` is that
    // member; for every other beneficiary type it identifies something that is
    // not a person.
    messageableUserId:
      cause.beneficiaryType === 'Member' ? cause.beneficiaryId ?? null : null,
  };
}

/**
 * Each urgency's tone. Urgent and High ask for a supporter's attention; Moderate
 * and Ongoing are facts about the need. Moderate was drawn like High (visual
 * audit §4), and Urgent in the red that means failed or refused.
 */
const URGENCY_TONE: Record<string, StatusTone> = {
  Urgent: 'warning',
  High: 'warning',
  Moderate: 'neutral',
  Ongoing: 'neutral',
};

export default function DonationCausesScreen() {
  const insets = useSafeAreaInsets();
  const gutter = useScreenGutter();
  // No `showAlert` on this screen any more. The only thing it announced was the
  // fabricated "Cause Submitted!", and there is now nothing here that completes
  // a server action worth confirming.
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [postCauseVisible, setPostCauseVisible] = useState(false);
  const [selectedCause, setSelectedCause] = useState<CauseView | null>(null);

  // The "Post a Cause" draft state is gone with the form it fed. It held a
  // title, a description, a phone number and a support type, none of which any
  // route in either repository accepts — keeping the state would have kept the
  // shape of a submission that cannot be made.

  const country = useLocationStore((state) => state.currentLocation?.countryCode);
  const causesQuery = useDonationCauses(country ?? undefined);

  const causes = React.useMemo(
    () => (causesQuery.data ?? []).map(toCauseView),
    [causesQuery.data]
  );

  const filtered = causes.filter((c) => {
    if (activeFilter && !c.supportTypes.includes(activeFilter)) return false;
    if (search.trim() && !c.title.toLowerCase().includes(search.toLowerCase()) && !c.description.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleCall = (phone: string) => Linking.openURL(`tel:${phone}`);
  const handleMessage = async (cause: CauseView) => {
    if (!cause.messageableUserId) return;

    await ConversationHub.openOrCreateConversation({
      recipientId: cause.messageableUserId,
      recipientName: cause.organizer,
      contextType: 'CommunityEvent',
      entityId: cause.id,
      entityTitle: cause.title,
      entitySubtitle: 'Charitable Cause',
      entityStatus: 'Active',
      deepLink: `/marketplace/donation-causes`,
      campaignSource: 'donation_cause',
    });
  };

  // ── Posting a cause — Remediation Wave B′ ──────────────────────────────────
  //
  // This form collected a title, a description, a contact number and a support
  // type, ran a 1.2-second `setTimeout`, cleared itself and said:
  //
  //     Cause Submitted! 🤝
  //     Your charitable cause has been submitted for community review and will
  //     be listed shortly.
  //
  // Nothing was submitted and nothing was reviewed. A member raising money for a
  // funeral or a medical bill was told their appeal was in a moderation queue.
  //
  // ── Why it could not simply be wired ─────────────────────────────────────────
  //
  // **There is no `POST /donations/causes`.** `Diaspora.Modules.Financial`'s
  // giving surface is `GET /donations/causes`, `POST /donations`,
  // `GET /giving/me`, the receipt read, the contribution funds and
  // `POST /contributions` — and that is all of it. The module has a complete
  // `DonationCause` aggregate, an `IDonationCauseRepository`, EF configuration
  // and a `DonationCauseId`, with **no write endpoint of any kind**. That
  // combination is the exact shape this remediation keeps finding, and a route
  // name is not evidence a route exists.
  //
  // ── What does exist, and why the member is sent there ────────────────────────
  //
  // A cause is not something a member posts directly. It is **created by
  // publishing a campaign** — `CampaignCommandHandlers.PublishAsync` calls
  // `DonationCause.Open(...)`, derives the cause code from the campaign, and
  // copies the campaign's title, summary, urgency, currency, beneficiary and
  // accepted kinds onto it. The cause then stops and starts collecting with its
  // campaign.
  //
  // So the capability is real, the entry point is `POST /communities/campaigns`,
  // and Diaspora already has a screen for it: `community-life/campaign/create`,
  // which collects the target, the currency, the category, the beneficiary and
  // the terms acceptance that a campaign genuinely requires — none of which this
  // four-field form asked for. Replacing this form with a hand-off is therefore
  // not a downgrade; it is the difference between a control that lies and a
  // control that arrives somewhere.
  //
  // ── The part that is still missing, stated rather than hidden ───────────────
  //
  // A campaign raises **money**. Three of the five support types this screen
  // offers — goods, volunteer service, professional skills — are not fundraising,
  // and there is no route anywhere in either repository that lists a
  // non-monetary appeal. The sheet says so in as many words instead of taking
  // the details and dropping them.
  const handleStartCampaign = () => {
    setPostCauseVisible(false);
    router.push('/community-life/campaign/create');
  };

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader
        title="Charitable Causes"
        showBack
        textAction={{
          // "Post a Cause" described a submission this screen could not make.
          // "Raise a cause" describes what the sheet behind it now does:
          // explains where causes come from, and opens the campaign flow that
          // creates one. A quiet word rather than an amber button (Wave 2f):
          // this screen is for supporting causes, and raising one is a step away.
          label: 'Raise a cause',
          onPress: () => setPostCauseVisible(true),
        }}
      />

      {/* The page's introduction, on a quiet strip. It was a solid amber banner
          with white text (2.32:1), the largest decorative amber the audit found
          (VI-066). Amber is for one primary action (OD-2), and an introduction
          is not one. */}
      <Gutter>
        <Card variant="inset" className="flex-row items-start mt-3 mb-4">
          <Icon name="heart-outline" size="sm" tone="secondary" style={{ marginRight: 12, marginTop: 2 }} />
          <View className="flex-1">
            <Text className="text-base font-bold text-content-primary mb-0.5">Support a Community Cause</Text>
            <Text className="text-xs text-content-secondary leading-relaxed">
              Browse charitable causes posted by organisations and individuals in your diaspora community. Donate, volunteer, or offer goods & skills.
            </Text>
          </View>
        </Card>
      </Gutter>

      {/* Search bar */}
      <Gutter className="mb-3">
        <Input
          variant="search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search causes..."
        />
      </Gutter>

      {/* Filter chips */}
      <FilterChips
        options={FILTER_OPTIONS}
        value={activeFilter ?? ALL_CAUSES}
        onChange={(value) => setActiveFilter(value === ALL_CAUSES || value === activeFilter ? null : value)}
        size="sm"
        accessibilityLabel="Filter causes by support type"
        className="py-2.5 flex-grow-0"
        contentContainerStyle={{ paddingHorizontal: gutter, alignItems: 'center' }}
      />

      {/* Causes list */}
      <ScrollEndScrollView
        className="flex-1 pt-2"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Through the shared list state (FARCH-007, 27 Nov 2026). The error stays
            the financial area's own, with its retry. */}
        <ListState
          loading={causesQuery.isLoading}
          loadingLabel="Loading causes…"
          error={
            causesQuery.isError && causesQuery.error && causes.length === 0 ? (
              <FinancialErrorInline
                error={causesQuery.error as FinancialError}
                onRetry={causesQuery.refetch}
              />
            ) : null
          }
          isEmpty={filtered.length === 0}
          empty={{
            icon: 'search-outline',
            title: 'No causes found',
            message:
              causes.length === 0
                ? 'There are no causes listed near you at the moment.'
                : 'Try adjusting your search or filter',
          }}
        >
          {filtered.map((cause) => (
            <Card
              padding="lg"
              className="mb-4"
              key={cause.id}
              onPress={() => setSelectedCause(cause)}
            >
              {/* Header */}
              <View className="flex-row items-start justify-between mb-3">
                <View className="flex-row items-center flex-1 mr-3">
                  <View className="mr-3">
                    <Icon name={cause.icon} size="md" tone="primary" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-content-primary leading-snug">{cause.title}</Text>
                    <View className="flex-row items-center mt-1 flex-wrap gap-1">
                      <Text className="text-[11px] font-bold text-content-faint">{cause.organizer}</Text>
                      {cause.isVerified && (
                        <StatusPill tone="positive" label="Verified" icon="checkmark-circle" size="sm" />
                      )}
                      <Card variant="inset" padding="none" className="px-1.5 py-0.5">
                        <Text className="text-[11px] font-bold text-content-muted">{cause.organizerType}</Text>
                      </Card>
                    </View>
                  </View>
                </View>
                <StatusPill tone={URGENCY_TONE[cause.urgency] ?? 'neutral'} label={cause.urgency} />
              </View>

              {/* Description */}
              <Text className="text-xs text-content-tertiary leading-relaxed mb-3">{cause.description}</Text>

              {/* Support types */}
              <View className="flex-row flex-wrap gap-1.5 mb-3">
                {cause.supportTypes.map((t) => (
                  <Card variant="inset" padding="none" className="px-2.5 py-1" key={t}>
                    {/* Neutral, as the cause's own sheet writes them: a kind of help is a label. */}
                    <Text className="text-[11px] font-bold text-content-muted">{t}</Text>
                  </Card>
                ))}
              </View>

              {/* Meta. `postedAt` is gone: the mock carried a display string
                  ("2 days ago") and `DonationCauseResponse` has no created
                  timestamp at all, so there is nothing honest to render in its
                  place. GAP-11. */}
              <View className="flex-row items-center justify-between border-t border-faint pt-3 mb-3">
                <View className="flex-row items-center gap-1">
                  <Icon name="location-outline" size="xs" tone="faint" />
                  <Text className="text-[11px] text-content-faint">{cause.location || '—'}</Text>
                </View>
                <View className="flex-row items-center gap-1">
                  <Icon name="people-outline" size="xs" tone="faint" />
                  <Text className="text-[11px] text-content-faint">{cause.supportersCount} supporters</Text>
                </View>
              </View>

              {/* Action buttons */}
              <View className="flex-row gap-2">
                {cause.messageableUserId ? (
                // Outlined like Call: an amber button on every cause was amber
                // once per card, and amber is one action per screen (VI-060, OD-2).
                <Button
                  label="Message"
                  icon="chatbubble-outline"
                  variant="outline"
                  fullWidth={false}
                  className="flex-1"
                  onPress={(e) => { e.stopPropagation(); void handleMessage(cause); }}
                />
                ) : null}
                {cause.contactPhone ? (
                  <Button
                    label="Call"
                    icon="call-outline"
                    variant="outline"
                    fullWidth={false}
                    className="flex-1"
                    onPress={(e) => { e.stopPropagation(); void handleCall(cause.contactPhone!); }}
                  />
                ) : null}
              </View>
            </Card>
          ))}
        </ListState>
      </ScrollEndScrollView>

      {/* Raise a Cause sheet */}
      <ModalScreen
        visible={postCauseVisible}
        onClose={() => setPostCauseVisible(false)}
        title="Raise a cause"
      >
        {/*
          What replaced the four-field form.

          The form is gone rather than disabled. A form that a member can
          still fill in is a form that still promises something at the end
          of it, and the promise is what was wrong here — not the styling.
        */}
        <Text className="text-sm text-content-secondary leading-relaxed mb-5">
          Causes on this page are the giving side of a{' '}
          <Text className="font-bold text-content-primary">Diaspora campaign</Text>. When a
          campaign is reviewed and published, Diaspora opens a cause for it and it appears here
          — so raising a cause means starting a campaign.
        </Text>

        <Card padding="lg" className="mb-5">
          <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">
            Raising money
          </Text>
          <Text className="text-sm text-content-secondary leading-relaxed mb-4">
            Start a campaign and set out what you are raising for, how much you need and who
            receives it. It is created as a draft — nothing is public and nothing can be given
            until it has been reviewed.
          </Text>
          <Button
            label="Start a campaign"
            icon="heart-outline"
            size="lg"
            onPress={handleStartCampaign}
            accessibilityHint="Opens the campaign form. Your campaign is created as a draft for review."
          />
        </Card>

        {/*
          The honest half. Naming the gap is the point: a member who needs
          winter coats collected should find out here, not after filling in a
          form that goes nowhere.
        */}
        <Card padding="lg">
          <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">
            Asking for goods, time or skills
          </Text>
          <Text className="text-sm text-content-secondary leading-relaxed">
            Diaspora cannot list an appeal for donated goods, volunteers or professional help
            yet. Campaigns raise money only, and there is nowhere on the platform to post a
            non-monetary appeal — so rather than take your details and do nothing with them, we
            would rather say so.
          </Text>
          <Text className="text-sm text-content-secondary leading-relaxed mt-3">
            In the meantime, the causes listed here that need goods or volunteers each show a
            way to contact the organiser directly.
          </Text>
        </Card>
      </ModalScreen>

      {/* Cause Details Modal */}
      <ModalScreen
        visible={!!selectedCause}
        onClose={() => setSelectedCause(null)}
        title="Cause Details"
      >
        {selectedCause && (
          <>
            <View className="items-center mb-6">
              <View className="mb-4">
                <Icon name={selectedCause.icon} size="xl" tone="primary" />
              </View>
              <Text className="text-xl font-bold text-content-primary text-center mb-2 px-4 leading-tight">{selectedCause.title}</Text>
              <View className="flex-row items-center gap-2">
                <Text className="text-xs text-content-faint font-bold">Posted by {selectedCause.organizer}</Text>
                {selectedCause.isVerified && (
                  <StatusPill tone="positive" label="Verified" icon="checkmark-circle" size="sm" />
                )}
              </View>
            </View>

            <Card padding="lg" className="mb-6">
              <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-2.5">About this cause</Text>
              <Text className="text-sm text-content-secondary leading-relaxed">{selectedCause.description}</Text>
            </Card>

            <Card padding="lg" className="mb-6">
              <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Support Types Needed</Text>
              <View className="flex-row flex-wrap gap-2">
                {selectedCause.supportTypes.map((t: string) => (
                  <Card variant="inset" padding="none" className="px-3.5 py-1.5" key={t}>
                    <Text className="text-xs font-bold text-content-muted">{t}</Text>
                  </Card>
                ))}
              </View>
            </Card>

            <Card padding="lg" className="mb-8">
              <Text className="text-xs font-bold text-content-faint uppercase tracking-widest mb-3">Location & Status</Text>
              <View className="gap-2.5">
                <View className="flex-row justify-between border-b border-subtle/50 pb-2">
                  <View className="flex-row items-center gap-1">
                    <Icon name="location-outline" size="xs" tone="muted" />
                    <Text className="text-xs text-content-muted font-semibold">Location</Text>
                  </View>
                  <Text className="text-xs text-content-strong font-bold">{selectedCause.location}</Text>
                </View>
                <View className="flex-row justify-between border-b border-subtle/50 pb-2">
                  <View className="flex-row items-center gap-1">
                    <Icon name="flash-outline" size="xs" tone="muted" />
                    <Text className="text-xs text-content-muted font-semibold">Urgency Level</Text>
                  </View>
                  <Text className="text-xs text-content-strong font-bold">{selectedCause.urgency}</Text>
                </View>
                {/* A "📅 Posted" row stood here. `DonationCauseResponse` has
                  * no posted or created date -- it was a `MOCK_CAUSES` field
                  * that the real route does not carry -- so the row rendered
                  * its label beside an empty value. `useState<any>` is what
                  * let it survive the swap. */}
              </View>
            </Card>

            <View className="flex-col gap-3 mb-10">
              {/*
                Giving money, where the cause takes it.

                Three of the five support types are not money, and B15's
                giving model is built around that — so a cause that needs
                winter coats gets no donate button, and the two contact
                actions below stay the whole of what it offers.
              */}
              {selectedCause.acceptsMoney ? (
                <TouchableOpacity
                  onPress={() => {
                    const code = selectedCause.code;
                    setSelectedCause(null);
                    router.push({ pathname: '/wallet/donate', params: { cause: code } });
                  }}
                  className="w-full py-4 rounded-2xl items-center justify-center"
                  style={{ backgroundColor: palettes.secondary[500] }}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityLabel={`Give money to ${selectedCause.title}`}
                >
                  <Text className="text-white font-bold text-sm">Give with Diaspora</Text>
                </TouchableOpacity>
              ) : (
                <Card variant="inset" padding="none" className="w-full py-3.5 px-4">
                  <Text className="text-[11px] font-bold text-content-tertiary text-center leading-relaxed">
                    This cause needs {selectedCause.supportTypes.join(', ').toLowerCase()} rather than
                    money. Get in touch to arrange it.
                  </Text>
                </Card>
              )}

              {selectedCause.messageableUserId ? (
              <Button
                label="Message organizer"
                icon="chatbubble-outline"
                size="lg"
                onPress={() => handleMessage(selectedCause)}
              />
              ) : null}
              {selectedCause.contactPhone ? (
                <Button
                  label="Call Organizer"
                  icon="call-outline"
                  variant="outline"
                  size="lg"
                  onPress={() => handleCall(selectedCause.contactPhone!)}
                />
              ) : null}
            </View>
          </>
        )}
      </ModalScreen>
    </View>
  );
}
