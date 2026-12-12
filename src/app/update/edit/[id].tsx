// ─────────────────────────────────────────────────────────────────────────────
// Edit an update — the author's own post (14 Oct 2026)
//
// `updatePost` and `useUpdatePost` were written in Wave D and no screen called
// them, so an author's only remedy for a typo was to remove the update and post
// it again, losing every comment on it.
//
// What is editable is what `UpdatePostRequest` carries: the words, the title, a
// change summary for the revision history, and — for a published alert — its
// urgency. Category, visibility, location, expiry and the poll are not on the
// request, so they are not on this form; offering them would collect changes the
// server discards. Photos are not edited here and are kept by leaving
// `attachments` out of the request — see `postEditRequest`.
//
// Ownership is the server's `canEdit`, never a comparison on the device: the
// post's author id is not on the wire (see `update/[id].tsx`).
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { ScreenHeader } from '@/components/ScreenHeader';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import { FilterChips } from '@/components/Chip';
import { EmptyState } from '@/components/EmptyState';
import { Skeleton } from '@/components/Skeleton';
import { useAlertCapabilities, usePost, useUpdatePost } from '@/hooks/community-social';
import {
  POST_BODY_MAX_LENGTH,
  POST_TITLE_MAX_LENGTH,
  postEditRequest,
} from '@/lib/api/community-social-api';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';
import type { CommunityPostUrgency } from '@/types/community-social';
import { Gutter, useScreenGutter } from '@/components/layout/gutter';

const URGENCIES: { value: CommunityPostUrgency; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'emergency', label: 'Emergency' },
];

function serverMessage(cause: unknown): string {
  const detail = (cause as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string' && detail.trim().length > 0) return detail;
  return 'Your changes were not saved. Please try again in a moment.';
}

export default function EditUpdateScreen() {
  const gutter = useScreenGutter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === 'string' && id.length > 0 ? id : null;
  const back = () => backOr(postId ? `/update/${postId}` : '/(tabs)');

  const { post, isLoading, isNotFound, isSignedOut, isHeld, error, refresh } = usePost(postId);
  const { updatePost, isPending } = useUpdatePost();
  const queryClient = useQueryClient();
  const { showToast, showAlert } = useNotification();

  const [body, setBody] = useState('');
  const [title, setTitle] = useState('');
  const [urgency, setUrgency] = useState<CommunityPostUrgency | null>(null);
  const [changeSummary, setChangeSummary] = useState('');
  const [prefilled, setPrefilled] = useState(false);

  // Prefill once. A background refetch must not overwrite what the author is typing.
  useEffect(() => {
    if (post && !prefilled) {
      setBody(post.body);
      setTitle(post.title ?? '');
      setUrgency(post.urgency ?? null);
      setPrefilled(true);
    }
  }, [post, prefilled]);

  // Urgency belongs to alerts, and `AmendAlert` refuses anything but a published
  // post — so the control is shown only where the server would accept it.
  const urgencyEditable = Boolean(post?.urgency) && post?.status === 'published';
  const { capabilities } = useAlertCapabilities(urgencyEditable);
  const urgencies = URGENCIES.filter(
    (level) =>
      level.value !== 'emergency' ||
      post?.urgency === 'emergency' ||
      capabilities?.canPublishEmergency === true
  );

  const changed = useMemo(() => {
    if (!post) return false;
    return (
      body.trim() !== post.body.trim() ||
      title.trim() !== (post.title ?? '').trim() ||
      (urgencyEditable && urgency !== (post.urgency ?? null))
    );
  }, [post, body, title, urgency, urgencyEditable]);

  // Named, so the member knows why Save is greyed out.
  const missing = body.trim().length === 0 ? 'The update text is required.' : null;
  const canSave = changed && !missing && !isPending;

  const save = async () => {
    if (!post || !canSave) return;
    try {
      await updatePost(
        post.postId,
        postEditRequest(post, {
          body,
          title,
          urgency: urgencyEditable ? urgency : null,
          changeSummary,
        })
      );
      void queryClient.invalidateQueries();
      showToast({ type: 'success', title: 'Update saved', message: 'Your changes are live.' });
      back();
    } catch (cause) {
      // The form keeps everything the member typed.
      showAlert({ type: 'error', title: 'Could not save your update', message: serverMessage(cause) });
    }
  };

  let content: React.ReactNode;

  if (isLoading) {
    content = (
      <Gutter className="py-4">
        <Skeleton height={48} className="mb-4" />
        <Skeleton height={160} />
      </Gutter>
    );
  } else if (!post && error && !isNotFound && !isSignedOut) {
    // Nothing answered: no signal, a timeout, a 500. The update may be fine, so
    // this says so and offers to ask again. "Not available" below is reserved
    // for an answer; it used to cover this too (11 Dec 2026).
    content = (
      <EmptyState
        layout="screen"
        alert
        icon="cloud-offline-outline"
        title="We could not load this update"
        message={error}
        actions={[{ label: 'Try again', onPress: refresh }]}
      />
    );
  } else if (!post && isHeld) {
    // Held while the app believes it is offline: no answer yet, and the read
    // goes out by itself once it is online.
    content = (
      <EmptyState
        layout="screen"
        icon="cloud-offline-outline"
        title="You are offline"
        message="This update will open by itself when you are back online."
      />
    );
  } else if (!post) {
    content = (
      <EmptyState
        layout="screen"
        icon="warning-outline"
        title="This update is not available"
        message={error ?? 'It may have been removed.'}
      />
    );
  } else if (!post.canEdit) {
    content = (
      <EmptyState
        layout="screen"
        icon="lock-closed-outline"
        title="You can only edit your own updates"
        message="This update was posted by somebody else."
      />
    );
  } else {
    content = (
      <ScrollView className="flex-1" contentContainerStyle={{ paddingVertical: 16, paddingHorizontal: gutter, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        <Input
          label="Title (optional)"
          value={title}
          onChangeText={setTitle}
          maxLength={POST_TITLE_MAX_LENGTH}
          className="mb-4"
        />
        <Input
          label="Update"
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={POST_BODY_MAX_LENGTH}
          className="mb-4"
          rows={5}
          error={missing ?? undefined}
        />
        <Text className="text-xs text-content-faint -mt-2 mb-4 text-right">
          {body.length}/{POST_BODY_MAX_LENGTH}
        </Text>

        {urgencyEditable ? (
          <View className="mb-4">
            <Text className="mb-2 text-sm font-medium text-content-muted">Urgency</Text>
            <FilterChips
              options={urgencies}
              value={urgency}
              onChange={setUrgency}
              scroll={false}
              accessibilityLabel="Urgency"
            />
          </View>
        ) : null}

        <Input
          label="What did you change? (optional)"
          placeholder="e.g. Corrected the road name"
          value={changeSummary}
          onChangeText={setChangeSummary}
          maxLength={200}
          className="mb-4"
        />

        {post.attachments.length > 0 ? (
          <Text className="text-xs text-content-faint mb-4">
            Photos on this update are kept as they are.
          </Text>
        ) : null}

        <Button
          label="Save changes"
          onPress={() => void save()}
          disabled={!canSave}
          isLoading={isPending}
          loadingLabel="Saving…"
        />
        {!changed && !isPending ? (
          <Text className="text-xs text-content-faint mt-2 text-center">No changes yet.</Text>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <View className="flex-1 bg-surface-background">
      <ScreenHeader title="Edit update" showBack onBack={back} />
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {content}
      </KeyboardAvoidingView>
    </View>
  );
}
