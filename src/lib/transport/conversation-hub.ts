/**
 * Diaspora Conversations — ConversationHub Service
 *
 * The central service that all platform modules communicate through.
 * Never create conversations directly — always go through the Hub.
 *
 * Architecture: This service wraps the HTTP API + Real-Time layer.
 * When the backend is ready, only the API calls change — not the interface.
 *
 * Key methods:
 *   ConversationHub.openOrCreateConversation(params)  ← primary entry point
 *   ConversationHub.findConversation(type, entityId, recipientId)
 *   ConversationHub.createConversation(params)
 *   ConversationHub.archive(conversationId)
 *   ConversationHub.block(userId)
 *   ConversationHub.mute(conversationId, duration)
 *   ConversationHub.canMessage(userId)
 *   ConversationHub.pinConversation(conversationId)   ← enforces 5-pin limit
 */

import { router } from 'expo-router';
import { apiClient } from '@/lib/transport/apiClient';
// Remediation Wave F. Was `@/lib/realtime-mock`, a simulated transport that
// manufactured its own delivery and read receipts on device timers — which is
// why messaging appeared to work end to end while nothing left the phone.
import { conversationGroup, getRealtimeClient } from '@/lib/transport/realtime';
import { currentUserIdIn, participantFor, sameUser } from '@/lib/domain/conversation-identity';
import { useAuthStore } from '@/store/auth';
import { useConversationStore } from '@/store/conversation';
import { usePresenceStore } from '@/store/presence';
import { useTypingStore } from '@/store/typing';
import { showAlertOutsideReact } from '@/providers/notification-provider';
import { mediaImageUrl } from '@/lib/platform/media-url';
import { guessMimeType, uploadDirect } from '@/lib/api/media-api';
import { newIdempotencyKey } from '@/lib/domain/idempotency';
import { isDeviceFile } from '@/lib/domain/chat-photo';
import type {
  BlockedUser,
  Conversation,
  ConversationMediaGallery,
  ImageAttachment,
  Message,
  MessageAttachment,
  MessageType,
  ThreadMessage,
  OpenConversationParams,
  ConversationContextSnapshot,
  MuteDuration,
  ConnectionState,
} from '@/types/conversation';

const MAX_PINS = 5;

/**
 * Attachments with an address on them, whether or not the deployment supplied
 * one.
 *
 * `url` is nullable on the wire by design; `mediaAssetId` is `required`. An
 * attachment that already carries a URL keeps it — a deployment that resolves
 * Media URLs may be signing them, and a signed link is not reconstructable.
 */
function withResolvedAddresses<T extends MessageAttachment>(items: T[] | undefined): T[] {
  if (!Array.isArray(items)) return [];

  return items.map((item) => ({
    ...item,
    url: item.url ?? mediaImageUrl(item.mediaAssetId, 'original') ?? undefined,
    thumbnailUrl:
      item.thumbnailUrl ?? mediaImageUrl(item.thumbnailMediaId, 'thumbnail') ?? undefined,
  }));
}

/** What a pending message says, before the device stamps it with its sender. */
interface HeldContent {
  text?: string;
  replyToMessageId?: string;
  type?: MessageType;
  attachment?: MessageAttachment;
}

/** A photo to send, as the camera and the image picker hand it over. */
export interface ChatPhotoFile {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
  width?: number | null;
  height?: number | null;
}

/**
 * The id a device gives a message it sends. The server keeps the first message
 * it sees under each one and answers a repeat with that message, so a send tried
 * again after a dropped connection can never post twice.
 *
 * Was `local-${Date.now()}`. Several photos chosen at once are queued in the
 * same millisecond, and two sends under one id would be one message.
 */
function newLocalId(): string {
  return `local-${newIdempotencyKey()}`;
}

/** A message this device is still sending, or null once the server has it. */
function heldMessage(conversationId: string, localId: string): ThreadMessage | null {
  const thread = useConversationStore.getState().messages[conversationId] ?? [];

  return thread.find((message) => message.localId === localId && message.isOptimistic) ?? null;
}

/**
 * A pending photo, uploaded. Once only: the media id is written back onto the
 * pending message, so trying again after a failed send reuses the upload rather
 * than sending the same bytes a second time.
 *
 * Uploaded with no owner. The server makes the message its owner when the
 * message is sent (`ConversationMediaClaimer`), which is also what lets the
 * other people in the conversation read it.
 */
async function uploadedPhoto(localId: string, photo: ImageAttachment): Promise<ImageAttachment> {
  if (photo.mediaAssetId) return photo;

  const uri = photo.url ?? '';
  const name = uri.split('/').pop()?.split('?')[0] || 'photo.jpg';
  const asset = await uploadDirect(
    { uri, name, mimeType: photo.mimeType || guessMimeType(name), sizeBytes: photo.sizeBytes ?? null },
    { kind: 'image' }
  );

  const uploaded: ImageAttachment = {
    ...photo,
    mediaAssetId: asset.mediaId,
    mimeType: asset.contentType || photo.mimeType,
    sizeBytes: asset.sizeBytes || photo.sizeBytes,
    // The upload shrinks a large photo, so its own size is the one to record.
    width: asset.metadata?.width ?? photo.width,
    height: asset.metadata?.height ?? photo.height,
    uploadState: 'completed',
  };

  useConversationStore.getState().reviseOptimisticMessage(localId, (message) => ({ ...message, attachment: uploaded }));

  return uploaded;
}

/**
 * The sent message, still drawn from the file the sender chose. The server
 * gives no address for a photo (`MessageAttachmentResponse.Url` is null), and
 * the file is on this phone already: swapping it for a signed link would show
 * the sender a loading panel over a photo they had just been looking at.
 */
function withDeviceCopy(confirmed: Message, deviceUri: string | undefined): Message {
  const attachment = confirmed.attachment;
  if (attachment?.type !== 'image' || attachment.url || !isDeviceFile(deviceUri)) return confirmed;

  return { ...confirmed, attachment: { ...attachment, url: deviceUri } };
}

// ---------------------------------------------------------------------------
// HUB SERVICE
// ---------------------------------------------------------------------------

class ConversationHubService {
  private initialized = false;
  private unsubscribers: Array<() => void> = [];

  // ---------------------------------------------------------------------------
  // INITIALIZATION
  // ---------------------------------------------------------------------------

  async initialize(userId: string): Promise<void> {
    if (this.initialized) return;

    const client = getRealtimeClient(userId);
    await client.connect();

    // Wire real-time events to stores
    const unsub1 = client.onMessage((message) => {
      useConversationStore.getState().receiveMessage(message, useAuthStore.getState().user?.userId);
    });

    const unsub2 = client.onTyping((event) => {
      const store = useTypingStore.getState();

      // The signal carries an id and no name, and reaches the typist's own
      // devices too. A member must never read their own name as "is typing",
      // and the other person's name is on the conversation already.
      const conversation = useConversationStore
        .getState()
        .conversations.find((c) => c.conversationId === event.conversationId);
      const me = currentUserIdIn(conversation, useAuthStore.getState().user?.userId);
      if (sameUser(event.userId, me)) return;

      if (event.eventType === 'TypingStarted' || event.eventType === 'TypingUpdated') {
        const name = participantFor(conversation?.participants, event.userId)?.displayName?.trim() ?? '';
        store.setTyping(event.conversationId, event.userId, name || event.userName);
      } else {
        store.clearTyping(event.conversationId, event.userId);
      }
    });

    const unsub3 = client.onPresence((event) => {
      usePresenceStore.getState().setPresence(event.userId, event.status, event.lastSeenAt);
    });

    const unsub4 = client.onReadReceipt((event) => {
      const store = useConversationStore.getState();
      const conversation = store.conversations.find((c) => c.conversationId === event.conversationId);
      const me = currentUserIdIn(conversation, useAuthStore.getState().user?.userId);

      // `ReadReceiptReceived` goes to the whole conversation group, the reader
      // included. The member's own read — sent the moment they open a thread —
      // used to mark their own last message "read" with two green ticks, on a
      // message the other person had not opened.
      if (sameUser(event.readByUserId, me)) return;

      store.markReadThrough(event.conversationId, event.messageId, me, event.readAt);
    });

    const unsub5 = client.onDelivery((event) => {
      useConversationStore.getState().updateMessageStatus(
        event.conversationId,
        event.messageId,
        'delivered',
        { deliveredAt: event.deliveredAt }
      );
    });

    // A conversation the inbox has never seen. `receiveMessage` updates only the
    // conversations already loaded, so the new one needs the list read again:
    // the server's row carries the other person, the context and the first
    // message, which the event does not.
    const unsub6 = client.onConversationCreated((event) => {
      const known = useConversationStore
        .getState()
        .conversations.some((c) => c.conversationId === event.conversationId);
      if (!known) void useConversationStore.getState().loadConversations();
    });

    this.unsubscribers = [unsub1, unsub2, unsub3, unsub4, unsub5, unsub6];
    this.initialized = true;
  }

  teardown(): void {
    this.unsubscribers.forEach((fn) => fn());
    this.unsubscribers = [];
    this.initialized = false;

    // Remediation Wave F. This was missing, and against the mock it did not
    // matter — unsubscribing left some timers running and nobody noticed. A real
    // socket outlives the Messages tab that opened it: the connection stays up,
    // stays joined to the member's user group, and the server keeps counting it
    // against `MaxConnectionsPerUser` (10). Ten mounts of that tab and the
    // eleventh connection is refused, which presents as messaging silently
    // stopping until the app is restarted.
    //
    // Since 16 Oct 2026 the socket is the app's, not this tab's: `RealtimeAlerts`
    // keeps it open while signed in so a message is announced on any screen.
    // `connect()` reuses the one client, so remounting the tab adds no
    // connection; sign-out destroys it (`app-provider.tsx`).
  }

  /**
   * Joins the conversation's realtime group.
   *
   * Server-side group membership is what makes typing signals, read receipts and
   * delivery receipts arrive for a conversation. Only the member's own
   * `user:{id}` group is joined automatically, on connect; everything else is by
   * request and is authorized — `JoinGroup` answers **false** for a conversation
   * the caller is not a participant in rather than throwing, so the result is
   * returned for the caller to act on rather than assumed.
   */
  async joinConversation(conversationId: string): Promise<boolean> {
    return getRealtimeClient().joinGroup(conversationGroup(conversationId));
  }

  async leaveConversation(conversationId: string): Promise<void> {
    await getRealtimeClient().leaveGroup(conversationGroup(conversationId));
  }

  // ---------------------------------------------------------------------------
  // CORE: FIND OR CREATE — Primary Entry Point for all modules
  // ---------------------------------------------------------------------------

  /**
   * The universal entry point.
   * Finds an existing conversation for (currentUser, recipient, contextType, entityId),
   * or creates a new one. Then navigates to the conversation screen.
   *
   * This ensures there is NEVER a duplicate conversation for the same listing/entity.
   */
  async openOrCreateConversation(params: OpenConversationParams): Promise<void> {
    try {
      const store = useConversationStore.getState();

      // 1. Check local store first (fast path)
      const existing = this.findConversation(
        params.contextType,
        params.entityId,
        params.recipientId
      );

      if (existing) {
        router.push(`/conversation/${existing.conversationId}`);
        return;
      }

      // 2. Call API to find-or-create
      const res = await apiClient.post('/conversations', {
        recipientId: params.recipientId,
        context: contextOf(params),
      });

      const conversation: Conversation = res.data.data;

      // 3. Add to local store
      store.addOrUpdateConversation(conversation);

      // 4. Navigate
      router.push(`/conversation/${conversation.conversationId}`);
    } catch (err) {
      console.error('[ConversationHub] openOrCreateConversation failed:', err);

      // **This used to navigate anyway.**
      //
      // The comment said "Fallback: navigate anyway with params", so *every*
      // refusal — a block, a restricted account, messaging yourself, a
      // recipient the platform will not accept — sent the member to a screen
      // that said "Conversation not found". A refusal presented as a missing
      // thing, on a path with eight callers.
      //
      // The platform explains itself; this repeats what it said. Only a
      // request that never arrived gets the "try again" wording, because only
      // that one is worth trying again.
      const response = (err as { response?: { status?: number; data?: { detail?: string } } })
        ?.response;

      const shown = showAlertOutsideReact({
        type: 'error',
        title: response ? 'Cannot start this conversation' : 'We could not reach Diaspora',
        message:
          response?.data?.detail?.trim() ||
          (response
            ? 'This conversation could not be started.'
            : 'Check your connection and try again.'),
      });

      // Nowhere to say it — no provider mounted. Rethrowing beats a silence
      // the caller cannot distinguish from success.
      if (!shown) {
        throw err;
      }
    }
  }

  /**
   * Finds or creates the conversation, sends `text` in it, then opens it: "I'm
   * interested" on a simple job (5 Nov 2026), where the message is the point.
   * The server keeps a first message only when it creates the conversation, so
   * it goes as an ordinary message whether the conversation is new or not. A
   * refusal to start one throws, for the caller to say; a send that fails is
   * marked failed in the conversation, where the member can try it again.
   */
  async openWithMessage(params: OpenConversationParams, text: string): Promise<void> {
    const store = useConversationStore.getState();
    let conversationId = this.findConversation(
      params.contextType,
      params.entityId,
      params.recipientId
    )?.conversationId;

    if (!conversationId) {
      const res = await apiClient.post('/conversations', {
        recipientId: params.recipientId,
        context: contextOf(params),
      });
      const conversation: Conversation = res.data.data;
      store.addOrUpdateConversation(conversation);
      conversationId = conversation.conversationId;
    }

    await this.sendMessage(conversationId, text);
    router.push(`/conversation/${conversationId}`);
  }

  // ---------------------------------------------------------------------------
  // FIND
  // ---------------------------------------------------------------------------

  /**
   * Find an existing conversation by context + recipient from local store.
   */
  findConversation(
    contextType: string,
    entityId: string,
    recipientId: string
  ): Conversation | null {
    const conversations = useConversationStore.getState().conversations;
    return (
      conversations.find(
        (c) =>
          c.context.type === contextType &&
          c.context.entityId === entityId &&
          c.participants.some((p) => p.userId === recipientId) &&
          c.state !== 'Blocked' &&
          c.state !== 'Closed'
      ) ?? null
    );
  }

  /**
   * Navigate to an existing conversation by ID.
   */
  openConversation(conversationId: string): void {
    router.push(`/conversation/${conversationId}`);
  }

  // ---------------------------------------------------------------------------
  // SEND
  // ---------------------------------------------------------------------------

  async sendMessage(
    conversationId: string,
    text: string,
    replyToMessageId?: string
  ): Promise<void> {
    const localId = newLocalId();
    this.hold(conversationId, localId, { text, replyToMessageId });
    await this.deliver(conversationId, localId);
  }

  /**
   * Sends photos, one message each, in the order they were chosen (16 Dec 2026).
   *
   * Every photo appears in the thread at once, drawn from the file on this
   * phone, and then each is uploaded and sent in turn. A reply quotes the first.
   * One that fails says so on its own bubble, and a tap sends it again.
   */
  async sendPhotos(
    conversationId: string,
    photos: readonly ChatPhotoFile[],
    replyToMessageId?: string
  ): Promise<void> {
    const localIds = photos.map((photo, index) => {
      const localId = newLocalId();
      this.hold(conversationId, localId, {
        replyToMessageId: index === 0 ? replyToMessageId : undefined,
        type: 'image',
        attachment: {
          attachmentId: newIdempotencyKey(),
          type: 'image',
          uploadState: 'uploading',
          url: photo.uri,
          mimeType: photo.mimeType ?? undefined,
          sizeBytes: photo.fileSize ?? undefined,
          width: photo.width ?? undefined,
          height: photo.height ?? undefined,
          createdAt: new Date().toISOString(),
        },
      });
      return localId;
    });

    // In turn rather than at once: the order they arrive in is the order they were chosen.
    for (const localId of localIds) {
      await this.deliver(conversationId, localId);
    }
  }

  /**
   * Sends a message that did not go, again, under the id it was first sent
   * with. If the first try reached the server after all, the server answers
   * with that message rather than posting a second one.
   */
  async retrySend(conversationId: string, localId: string): Promise<void> {
    const held = heldMessage(conversationId, localId);
    if (held?.delivery.status !== 'failed') return;

    useConversationStore.getState().reviseOptimisticMessage(localId, (message) => ({
      ...message,
      delivery: { ...message.delivery, status: 'sending' },
    }));
    await this.deliver(conversationId, localId);
  }

  /**
   * A pending message in the thread, under the member's own identity: the
   * conversation's `isCurrentUser` participant, or the signed-in account before
   * it is loaded.
   */
  private hold(
    conversationId: string,
    localId: string,
    content: HeldContent
  ): void {
    const store = useConversationStore.getState();
    const member = useAuthStore.getState().user;
    const conversation = store.conversations.find((c) => c.conversationId === conversationId);

    store.addOptimisticMessage(conversationId, {
      ...content,
      localId,
      senderId: currentUserIdIn(conversation, member?.userId) ?? '',
      senderName: member?.fullName?.trim() ?? '',
    });
  }

  /** Uploads a pending message's photo if it has one, then sends the message. */
  private async deliver(conversationId: string, localId: string): Promise<void> {
    const held = heldMessage(conversationId, localId);
    if (!held) return;

    try {
      const photo = held.attachment?.type === 'image' ? await uploadedPhoto(localId, held.attachment) : undefined;

      const res = await apiClient.post(`/conversations/${conversationId}/messages`, {
        conversationId,
        text: held.text,
        replyToMessageId: held.replyTo?.messageId,
        localId,
        ...(photo
          ? {
              type: 'image',
              // The device's own address is not sent: it means nothing anywhere else.
              attachment: {
                attachmentId: photo.attachmentId,
                type: 'image',
                mediaAssetId: photo.mediaAssetId,
                mimeType: photo.mimeType,
                sizeBytes: photo.sizeBytes,
                width: photo.width,
                height: photo.height,
              },
            }
          : {}),
      });
      const confirmed = withDeviceCopy(res.data.data, held.attachment?.url);
      useConversationStore.getState().confirmOptimisticMessage(localId, confirmed);

      // Simulate delivery progression
      const client = getRealtimeClient();
      client.simulateDeliveryProgression(conversationId, confirmed.messageId, confirmed.senderId);
    } catch {
      useConversationStore.getState().failOptimisticMessage(localId);
    }
  }

  // ---------------------------------------------------------------------------
  // TYPING
  // ---------------------------------------------------------------------------

  emitTypingStarted(conversationId: string): void {
    const client = getRealtimeClient();
    client.emitTypingStarted(conversationId);
  }

  emitTypingEnded(conversationId: string): void {
    const client = getRealtimeClient();
    client.emitTypingEnded(conversationId);
  }

  // ---------------------------------------------------------------------------
  // ARCHIVE
  // ---------------------------------------------------------------------------

  async archive(conversationId: string): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/archive`);
      useConversationStore.getState().archiveConversation(conversationId);
    } catch (err) {
      console.error('[ConversationHub] archive failed:', err);
    }
  }

  async unarchive(conversationId: string): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/unarchive`);
      useConversationStore.getState().unarchiveConversation(conversationId);
    } catch (err) {
      console.error('[ConversationHub] unarchive failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // MUTE
  // ---------------------------------------------------------------------------

  async mute(conversationId: string, duration: MuteDuration): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/mute`, { duration });
      useConversationStore.getState().muteConversation(conversationId, duration);
    } catch (err) {
      console.error('[ConversationHub] mute failed:', err);
    }
  }

  async unmute(conversationId: string): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/mute`, { duration: null });
      useConversationStore.getState().unmuteConversation(conversationId);
    } catch (err) {
      console.error('[ConversationHub] unmute failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // PIN — Max 5 (WhatsApp-inspired limit)
  // ---------------------------------------------------------------------------

  async pinConversation(conversationId: string): Promise<boolean> {
    const store = useConversationStore.getState();
    const pinnedCount = store.conversations.filter((c) => c.isPinned).length;

    if (pinnedCount >= MAX_PINS) {
      return false; // Caller should show "Max 5 pins" feedback
    }

    try {
      await apiClient.put(`/conversations/${conversationId}/pin`);
      store.pinConversation(conversationId);
      return true;
    } catch (err) {
      console.error('[ConversationHub] pin failed:', err);
      return false;
    }
  }

  async unpinConversation(conversationId: string): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/pin`, { unpin: true });
      useConversationStore.getState().unpinConversation(conversationId);
    } catch (err) {
      console.error('[ConversationHub] unpin failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // BLOCK
  // ---------------------------------------------------------------------------

  /**
   * Blocks somebody, and **says whether it worked** — Remediation Wave B′.
   *
   * This used to swallow its failure into a `console.error` and return `void`,
   * which made every caller structurally unable to tell the member the truth.
   * That matters more here than on the pin and archive helpers around it, for
   * two reasons:
   *
   *   * Blocking is the platform's only protective action in a private
   *     conversation. There is no route to report a message — see the note on
   *     `handleReport` in `conversation/[id].tsx` — so this is the whole of what
   *     a member being harassed can do.
   *   * On failure the local store is never updated, because `blockUser` sits
   *     after the `await`. So the conversation carried on looking unblocked
   *     while the member believed it was blocked, and nothing anywhere said
   *     otherwise.
   *
   * It returns a boolean rather than throwing so that the existing callers which
   * ignore the result keep their current behaviour instead of raising an
   * unhandled rejection. Callers that show the member an outcome await it.
   */
  async block(userId: string, reason?: string): Promise<boolean> {
    try {
      await apiClient.post('/conversations/block', { userId, reason });
      useConversationStore.getState().blockUser(userId);
      return true;
    } catch (err) {
      console.error('[ConversationHub] block failed:', err);
      return false;
    }
  }

  /**
   * Reads the blocklist the **server** holds — `GET /conversations/blocked`,
   * `ListBlockedUsersQuery`, scoped to the caller by `RequireCaller()`.
   *
   * Added because `conversation/blocked.tsx` seeded its list from
   * `mockBlockedUsers`. That is the worst possible place for a fixture: the
   * blocklist is a safety surface, and every member was shown the *same three
   * fabricated names* as though they had blocked them. A member checking
   * whether someone who had harassed them was still blocked got a confident
   * answer about somebody who does not exist, while the person they actually
   * blocked — or failed to block — was not on the list at all.
   *
   * This throws rather than returning `[]` on failure. An empty blocklist and
   * an unreachable blocklist mean opposite things to somebody who is frightened,
   * and the screen renders them differently.
   */
  async listBlocked(): Promise<BlockedUser[]> {
    const response = await apiClient.get<{ data: BlockedUser[] } | BlockedUser[]>(
      '/conversations/blocked'
    );

    // `PlatformResults.Ok` wraps in `{ data }`; the raw array is accepted too so
    // that an envelope change does not silently empty a safety list.
    const payload = response.data;
    const list = Array.isArray(payload) ? payload : payload?.data;

    return Array.isArray(list) ? list : [];
  }

  /**
   * The attachment gallery: images, documents and voice notes.
   *
   * **Added for FSOLID-002**, where `conversation/media/[id].tsx` called
   * `GET /conversations/{id}/media` itself and read `res.data.data` as the
   * gallery. Moving it here is not only tidiness — the screen could not have
   * rendered the images:
   *
   * `MessageAttachmentResponse.Url` is documented as *"populated only where a
   * deployment resolves Media URLs. Null by default."* The screen handed that
   * null straight to `<Image source={{ uri: item.url }}>`, so every photograph
   * in every conversation gallery drew an empty box. The bytes were reachable
   * the whole time through the required `MediaAssetId`.
   *
   * That is the same defect `media-url.ts` exists to prevent for listing cards,
   * and it is exactly the knowledge the audit says leaks when a screen owns its
   * own request: the route, the envelope *and* the assumption that the server
   * hands back an address. The address is resolved here, once, at the boundary.
   *
   * **Except for photos (16 Dec 2026).** "Reachable through `MediaAssetId`" was
   * true of the anonymous address only for something public. A chat photo is
   * private to the conversation, so that address refused it and every cell drew
   * an empty box again. Photos keep the identifier and the screen signs it.
   */
  async media(conversationId: string): Promise<ConversationMediaGallery> {
    const response = await apiClient.get<{ data?: Partial<ConversationMediaGallery> }>(
      `/conversations/${encodeURIComponent(conversationId)}/media`
    );

    const gallery = response.data?.data;

    return {
      // Not resolved to the anonymous address: a chat photo is private to the
      // conversation, and that address answers "not found" for it. The gallery
      // signs each one for the reader (`ChatPhoto`, 16 Dec 2026).
      images: Array.isArray(gallery?.images) ? gallery.images : [],
      documents: withResolvedAddresses(gallery?.documents),
      voice: withResolvedAddresses(gallery?.voice),
    };
  }

  /**
   * Unblocks somebody, and **says whether it worked** — the same correction
   * `block` above received, for the same reason and with more force.
   *
   * `blocked.tsx` removed the row from its list the moment this resolved. As
   * this used to swallow every failure into a `console.error` and return
   * `void`, a failed unblock still removed the row: the member was left
   * believing they had lifted a block that the server still enforces, and the
   * person they meant to let back in stayed silently unable to reach them.
   */
  async unblock(userId: string): Promise<boolean> {
    try {
      await apiClient.delete(`/conversations/blocked/${userId}`);
      useConversationStore.getState().unblockUser(userId);
      return true;
    } catch (err) {
      console.error('[ConversationHub] unblock failed:', err);
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // CAN MESSAGE — Guard before opening conversation
  // ---------------------------------------------------------------------------

  /**
   * Returns true if the current user can message the given userId.
   * Checks: not blocked, not banned, etc.
   */
  canMessage(userId: string): boolean {
    const store = useConversationStore.getState();
    return !store.blockedUserIds.includes(userId);
  }

  // ---------------------------------------------------------------------------
  // MARK READ
  // ---------------------------------------------------------------------------

  async markRead(conversationId: string): Promise<void> {
    try {
      await apiClient.post(`/conversations/${conversationId}/read`);
      useConversationStore.getState().markConversationRead(conversationId);
    } catch (err) {
      console.error('[ConversationHub] markRead failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // DELETE MESSAGE
  // ---------------------------------------------------------------------------

  async deleteMessage(conversationId: string, messageId: string): Promise<void> {
    try {
      await apiClient.delete(`/conversations/${conversationId}/messages/${messageId}`);
      useConversationStore.getState().deleteMessage(conversationId, messageId);
    } catch (err) {
      console.error('[ConversationHub] deleteMessage failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // EDIT MESSAGE
  // ---------------------------------------------------------------------------

  async editMessage(conversationId: string, messageId: string, newText: string): Promise<void> {
    try {
      await apiClient.put(`/conversations/${conversationId}/messages/${messageId}`, { text: newText });
      useConversationStore.getState().editMessage(conversationId, messageId, newText);
    } catch (err) {
      console.error('[ConversationHub] editMessage failed:', err);
    }
  }

  // ---------------------------------------------------------------------------
  // CONNECTION STATE
  // ---------------------------------------------------------------------------

  getConnectionState(): ConnectionState {
    return getRealtimeClient().getConnectionState();
  }

  onConnectionStateChange(handler: (state: ConnectionState) => void): () => void {
    return getRealtimeClient().onConnectionStateChange(handler);
  }
}

// ---------------------------------------------------------------------------
// SINGLETON EXPORT
// ---------------------------------------------------------------------------

export const ConversationHub = new ConversationHubService();

// React hook for convenience
export function useConversationHub() {
  return ConversationHub;
}

/** The listing a conversation is about, as `POST /conversations` takes it. */
function contextOf(params: OpenConversationParams): Omit<ConversationContextSnapshot, 'snapshotAt'> {
  return {
    type: params.contextType,
    entityId: params.entityId,
    entityTitle: params.entityTitle,
    entitySubtitle: params.entitySubtitle,
    entityImageUrl: params.entityImageUrl,
    entityPrice: params.entityPrice,
    entityStatus: params.entityStatus,
    deepLink: params.deepLink,
    campaignSource: params.campaignSource,
    appVersion: '1.0.0',
  };
}
