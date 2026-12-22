// ─────────────────────────────────────────────────────────────────────────────
// Edit an event
//
// **Added 14 Oct 2026.** An organiser could remove their event (13 Oct) but not
// correct it: `updateEvent` existed, had been fixed from PUT to PATCH, and had no
// caller. This screen reads the event untranslated (`fetchEventForEdit` — the
// detail screen's `toEvent` folds the summary into the description and the
// category key into a name, the two things an edit has to send back) and saves
// through `saveEventEdits`, which sends only the fields that changed, then the
// photos. See the OWNER EDITS section of `lib/community-life-api.ts`.
//
// **Not editable here: the date, time and time zone.** `POST /events/{id}/schedule`
// exists, but the create screen builds its instants through `convertToInstant`
// and a zone picker, and this app has already stored events three hours out once.
// A second, simpler path to the same instants is how that comes back, so
// rescheduling waits until it can reuse the create screen's own timing step.
// Neither is the place or the venue (`/location`, a different request shape).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { usePhotoSource, type PhotoSource } from '@/hooks/photo-source';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { SearchableSelect } from '@/components/forms/SearchableSelect';
import { EmptyState } from '@/components/EmptyState';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { Gutter } from '@/components/layout/gutter';
import { useEventOrganiser } from '@/hooks/community-life';
import { useCommunityLifeCatalogue } from '@/hooks/community-life-catalogue';
import { toLocalFile } from '@/hooks/media';
import {
  editErrorMessage,
  eventEditFormFrom,
  eventEditMissing,
  eventEditProblem,
  fetchEventForEdit,
  saveEventEdits,
  type EventEditForm,
} from '@/lib/api/community-life-api';
import type { EventWire } from '@/lib/api/event-wire';
import { uploadDirect } from '@/lib/api/media-api';
import { photoUriOf } from '@/lib/platform/media-url';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';
import { communityLifeKeys } from '@/lib/api/community-life-api';
import { fixedColours, palettes } from '@/design-system/tokens';
import { Card } from '@/components/Card';

/** States in which the server refuses every edit (`EnsureEditable`). */
const LOCKED_STATUSES: Record<string, string> = {
  Cancelled: 'A cancelled event cannot be changed.',
  Completed: 'This event has already happened, so it cannot be changed.',
  Archived: 'A removed event cannot be changed.',
};

export default function EditEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Its own key, never shared with a list: an edit must start from what the
  // server holds now, not from a card fetched minutes ago.
  const query = useQuery({
    queryKey: communityLifeKeys.editEvent(id),
    queryFn: () => fetchEventForEdit(id),
    enabled: Boolean(id),
    staleTime: 0,
    gcTime: 0,
  });
  const organiser = useEventOrganiser(query.data);

  if (query.isLoading || organiser.isLoading) {
    return (
      <Frame>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color={palettes.primary[500]} />
        </View>
      </Frame>
    );
  }

  const wire = query.data;

  if (query.isError || !wire) {
    const notFound = (query.error as { httpStatus?: number } | null)?.httpStatus === 404;
    return (
      <Frame>
        <EmptyState
          layout="screen"
          alert={!notFound}
          icon={notFound ? 'search' : 'cloud-offline-outline'}
          title={notFound ? 'Event not found' : 'Could not open this event'}
          message={notFound ? 'This event is not there any more.' : editErrorMessage(query.error)}
          actions={notFound ? undefined : [{ label: 'Try again', onPress: () => void query.refetch() }]}
        />
      </Frame>
    );
  }

  if (organiser.isUnanswered) {
    return (
      <Frame>
        <EmptyState
          layout="screen"
          alert
          icon="cloud-offline-outline"
          title="We could not check whether you can edit this event"
          message="Check your connection and try again."
          actions={[{ label: 'Try again', onPress: organiser.checkAgain }]}
        />
      </Frame>
    );
  }

  // The rule the event page draws its controls by. The route checks again on
  // save, so this only decides whether to offer the form.
  if (!organiser.canManage) {
    return (
      <Frame>
        <EmptyState
          layout="screen"
          icon="lock-closed-outline"
          title="You can only edit your own events"
          message="This event is organised by someone else."
        />
      </Frame>
    );
  }

  const locked = wire.status ? LOCKED_STATUSES[wire.status] : undefined;
  if (locked) {
    return (
      <Frame>
        <EmptyState layout="screen" icon="calendar-outline" title="This event cannot be edited" message={locked} />
      </Frame>
    );
  }

  const eventId = wire.eventId ?? wire.id ?? id;
  // Keyed by revision, so a re-read underneath restarts the form from it.
  return <EditEventForm key={`${eventId}:${String(wire.revision ?? '')}`} eventId={eventId} wire={wire} />;
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit event" showBack onBack={() => backOr()} />
      {children}
    </View>
  );
}

/** A photo added in this session: uploaded already, attached on save. */
interface AddedPhoto {
  mediaId: string;
  /** The device's copy. The platform's rendition may still be processing. */
  localUri: string;
}

function EditEventForm({ eventId, wire }: { eventId: string; wire: EventWire }) {
  const bottomInset = useBottomInset();
  const client = useQueryClient();
  const { showAlert, showToast } = useNotification();
  // Camera or gallery, asked (Android UAT, 3 Nov 2026).
  const photoSource = usePhotoSource();
  const { eventCategories, isUnavailable: catalogueUnavailable } = useCommunityLifeCatalogue();

  const initial = useMemo(() => eventEditFormFrom(wire), [wire]);
  const [form, setForm] = useState<EventEditForm>(initial);
  const [removed, setRemoved] = useState<string[]>([]);
  const [added, setAdded] = useState<AddedPhoto[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const update = <K extends keyof EventEditForm>(key: K, value: EventEditForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  // One tile per asset: the cover is often in the gallery too.
  const existing = useMemo(() => {
    const seen = new Set<string>();
    return (wire.media ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .filter((ref): ref is { mediaId: string; role?: string } => {
        if (typeof ref.mediaId !== 'string' || seen.has(ref.mediaId)) return false;
        seen.add(ref.mediaId);
        return true;
      });
  }, [wire.media]);

  const isChanged =
    JSON.stringify(form) !== JSON.stringify(initial) || removed.length > 0 || added.length > 0;
  const stillNeeded = eventEditMissing(form);
  const valueProblem = stillNeeded.length > 0 ? null : eventEditProblem(form);

  const addPhotoFrom = async (source: PhotoSource) => {
    const assets = await photoSource.launch(source, { allowsEditing: true, aspect: [16, 9], quality: 0.8 });
    if (!assets) return;

    const picked = assets[0];
    setIsUploading(true);
    try {
      // Uploaded now, attached on save — so a member who leaves without saving
      // has changed nothing on the event.
      const asset = await uploadDirect(toLocalFile(picked));
      setAdded((current) => [...current, { mediaId: asset.mediaId, localUri: picked.uri }]);
    } catch (cause) {
      showAlert({ type: 'error', title: 'Photo not added', message: editErrorMessage(cause) });
    } finally {
      setIsUploading(false);
    }
  };

  const addPhoto = () => photoSource.ask('Add a photo', (source) => void addPhotoFrom(source));

  const save = async () => {
    setIsSaving(true);
    try {
      await saveEventEdits(eventId, wire, form, {
        removed,
        added: added.map((photo) => photo.mediaId),
      });
      // The event page, Discover, the calendar and Creator Studio all show it.
      void client.invalidateQueries();
      showToast({ type: 'success', title: 'Event updated', message: 'Your changes are saved.' });
      backOr(`/community-life/event/${eventId}`);
    } catch (cause) {
      // The form stays as typed. Every step of the save is safe to repeat.
      showAlert({ type: 'error', title: 'Not saved', message: editErrorMessage(cause) });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit event" showBack onBack={() => backOr(`/community-life/event/${eventId}`)} />

      <KeyboardAvoidingView behavior="padding" className="flex-1">
        <ScrollView className="flex-1 pt-2" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Gutter className="pb-8">
            <Input label="Title" value={form.title} onChangeText={(value) => update('title', value)} maxLength={200} className="mb-4" />
            <Input
              label="Summary"
              placeholder="The one line shown on event cards"
              value={form.summary}
              onChangeText={(value) => update('summary', value)}
              maxLength={400}
              multiline
              className="mb-4"
              rows={2}
            />
            <Input
              label="Description (optional)"
              value={form.description}
              onChangeText={(value) => update('description', value)}
              multiline
              className="mb-4"
              rows={5}
            />

            <SectionLabel>Category</SectionLabel>
            {catalogueUnavailable ? (
              <Text className="text-xs text-content-muted mb-2">
                The list of categories could not be loaded. The current one is kept.
              </Text>
            ) : (
              // The shared dropdown with search (14 Oct 2026); it was a chip wall.
              <SearchableSelect
                options={eventCategories.map((category) => ({ key: category.key, label: category.name }))}
                value={form.categoryKey || null}
                onChange={(value) => update('categoryKey', value)}
                isLoading={eventCategories.length === 0}
                searchPlaceholder="Search"
                testID="event-edit-category"
              />
            )}

            <View className="mt-6">
              <Input
                label="Places (optional)"
                placeholder="No limit"
                value={form.capacity}
                onChangeText={(value) => update('capacity', value)}
                keyboardType="number-pad"
                className="mb-4"
              />
              <Text className="text-xs text-content-muted -mt-2 mb-2 leading-relaxed">
                Leave it empty for no limit.
              </Text>
            </View>

            <Toggle
              label="Free to attend"
              hint="Untick it if people pay to come, and say how in the description."
              checked={form.isFree}
              onToggle={() => update('isFree', !form.isFree)}
            />

            <SectionLabel className="mt-6">How to reach you</SectionLabel>
            <Input label="Phone (optional)" value={form.phone} onChangeText={(value) => update('phone', value)} keyboardType="phone-pad" className="mb-4" />
            <Input label="WhatsApp (optional)" value={form.whatsApp} onChangeText={(value) => update('whatsApp', value)} keyboardType="phone-pad" className="mb-4" />
            <Input
              label="Email (optional)"
              value={form.email}
              onChangeText={(value) => update('email', value)}
              keyboardType="email-address"
              autoCapitalize="none"
              className="mb-4"
            />
            <Input
              label="Website (optional)"
              placeholder="https://"
              value={form.website}
              onChangeText={(value) => update('website', value)}
              keyboardType="url"
              autoCapitalize="none"
              className="mb-4"
            />

            <SectionLabel className="mt-2">Photos</SectionLabel>
            <PhotoGrid
              existing={existing}
              removed={removed}
              added={added}
              isUploading={isUploading}
              onRemoveExisting={(mediaId) => setRemoved((current) => [...current, mediaId])}
              onRestoreExisting={(mediaId) => setRemoved((current) => current.filter((item) => item !== mediaId))}
              onRemoveAdded={(mediaId) => setAdded((current) => current.filter((photo) => photo.mediaId !== mediaId))}
              onAdd={() => void addPhoto()}
            />
          </Gutter>
        </ScrollView>

        <Gutter className="py-4 border-t border-faint bg-surface-card" style={{ paddingBottom: Math.max(16, bottomInset) }}>
          {stillNeeded.length > 0 ? (
            <Text className="text-xs font-semibold text-content-muted mb-3">Still needed: {stillNeeded.join(', ')}</Text>
          ) : valueProblem ? (
            <Text className="text-xs font-semibold text-content-muted mb-3">{valueProblem}</Text>
          ) : null}
          <Button
            label="Save changes"
            isLoading={isSaving}
            disabled={!isChanged || stillNeeded.length > 0 || valueProblem !== null || isSaving || isUploading}
            onPress={save}
          />
        </Gutter>
      </KeyboardAvoidingView>
    </View>
  );
}

function PhotoGrid({
  existing,
  removed,
  added,
  isUploading,
  onRemoveExisting,
  onRestoreExisting,
  onRemoveAdded,
  onAdd,
}: {
  existing: { mediaId: string; role?: string }[];
  removed: string[];
  added: AddedPhoto[];
  isUploading: boolean;
  onRemoveExisting: (mediaId: string) => void;
  onRestoreExisting: (mediaId: string) => void;
  onRemoveAdded: (mediaId: string) => void;
  onAdd: () => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {existing.map((ref) => {
        const isRemoved = removed.includes(ref.mediaId);
        return (
          <Card padding="none" className="w-24 h-24 overflow-hidden" key={ref.mediaId}>
            <Image
              source={{ uri: photoUriOf(ref.mediaId, 'small') ?? undefined }}
              style={{ width: '100%', height: '100%', opacity: isRemoved ? 0.3 : 1 }}
              contentFit="cover"
            />
            {(ref.role === 'Cover' || ref.role === 'Logo') && !isRemoved ? (
              <View className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-xs bg-black/60">
                <Text className="text-[11px] font-bold text-white">{ref.role}</Text>
              </View>
            ) : null}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isRemoved ? 'Keep this photo' : 'Remove this photo'}
              onPress={() => (isRemoved ? onRestoreExisting(ref.mediaId) : onRemoveExisting(ref.mediaId))}
              className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 items-center justify-center"
            >
              <Icon name={isRemoved ? 'arrow-undo' : 'close'} size="xs" color={fixedColours.white} />
            </TouchableOpacity>
          </Card>
        );
      })}
      {added.map((photo) => (
        <Card padding="none" className="w-24 h-24 overflow-hidden" key={photo.mediaId}>
          <Image source={{ uri: photo.localUri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
          <View className="absolute left-1 bottom-1 px-1.5 py-0.5 rounded-xs bg-black/60">
            <Text className="text-[11px] font-bold text-white">New</Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Remove this new photo"
            onPress={() => onRemoveAdded(photo.mediaId)}
            className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/60 items-center justify-center"
          >
            <Icon name="close" size="xs" color={fixedColours.white} />
          </TouchableOpacity>
        </Card>
      ))}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Add a photo"
        disabled={isUploading}
        onPress={onAdd}
        className="w-24 h-24 rounded-xl border border-dashed border-subtle items-center justify-center"
      >
        {isUploading ? (
          <ActivityIndicator color={palettes.primary[500]} />
        ) : (
          <>
            <Icon name="add" size="md" tone="secondary" />
            <Text className="text-[11px] font-bold text-content-secondary mt-1">Add photo</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

function SectionLabel({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <Text className={`text-xs font-bold text-content-muted uppercase tracking-widest mb-3 ${className}`}>
      {children}
    </Text>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <Card
      className="flex-row items-center justify-between mt-2"
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      onPress={onToggle}
    >
      <View className="flex-1 mr-3">
        <Text className="text-sm font-bold text-content-primary">{label}</Text>
        {hint ? <Text className="text-xs text-content-muted mt-0.5">{hint}</Text> : null}
      </View>
      <Icon name={checked ? 'checkbox' : 'square-outline'} size="sm" tone={checked ? 'selection-control' : 'muted'} />
    </Card>
  );
}
