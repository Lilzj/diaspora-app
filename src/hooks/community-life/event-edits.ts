// Community Life hooks: the form that changes an event, and what a save of it does. ./index.ts is
// the overview of the whole module.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchEventForEdit } from '@/lib/api/community-life-api';
import {
  changedByOthers,
  changedParts,
  changesTo,
  eventEditFormFrom,
  eventEditMissing,
  eventEditProblem,
  hasPhotosLeft,
  sendChanges,
  whoIsTold,
  type EventChange,
  type EventEditForm,
  type EventPhotos,
} from '@/lib/api/event-edit';
import type { EventWire } from '@/lib/api/event-wire';
import {
  askToTell,
  changedMeanwhile,
  lockedMeanwhile,
  notAllSaved,
  notReadAgain,
} from '@/lib/community/event-edit-words';
import { changePlace, type EventPlace } from '@/lib/community/event-place';
import { changeTimes, type EventTimes } from '@/lib/community/event-times';
import { backOr } from '@/lib/platform/navigation';
import { useNotification } from '@/providers/notification-provider';

/**
 * What somebody has changed of an event, and the save.
 *
 * A save starts by reading the event again. What it says by then settles what is still to be sent,
 * after a save that got half-way or that nobody answered as well, and tells whether somebody else
 * has changed it in the meantime.
 */
export function useEventEdits(eventId: string, opened: EventWire) {
  const client = useQueryClient();
  const { showAlert, showToast } = useNotification();

  /** What the event says, as far as this form knows. A reading in the background does not change it. */
  const [event, setEvent] = useState(opened);
  const [form, setForm] = useState(() => eventEditFormFrom(opened));
  const [photos, setPhotos] = useState<EventPhotos>({ removed: [], added: [] });
  /** What was sent when no answer came. The event may say so by now. */
  const [unanswered, setUnanswered] = useState<EventEditForm | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // A save can outlast the screen. It still says how it went, and takes nobody off the next one.
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  /** One at a time: a button can be pressed twice before it is drawn as busy. */
  const isBusy = useRef(false);
  const run = async (work: () => Promise<void>) => {
    if (isBusy.current) return;
    isBusy.current = true;
    setIsSaving(true);
    try {
      await work();
    } finally {
      isBusy.current = false;
      setIsSaving(false);
    }
  };

  const send = async (changes: EventChange[], now: EventWire) => {
    const sent = await sendChanges(changes, now);
    setEvent(sent.event);
    if (sent.isUnanswered) setUnanswered(form);
    // The event page, Discover, the calendar and Creator Studio all show it. Only a press that was
    // refused outright has changed nothing.
    const isRefused = sent.left.length > 0 && sent.saved.length === 0 && !sent.isUnanswered;
    if (!isRefused) void client.invalidateQueries();

    if (sent.left.length > 0) {
      showAlert(notAllSaved(sent));
      return;
    }
    showToast({ type: 'success', title: 'Event updated', message: 'Your changes are saved.' });
    if (isOpen.current) backOr(`/community-life/event/${eventId}`);
  };

  const save = async () => {
    let now: EventWire;
    try {
      now = await fetchEventForEdit(eventId);
    } catch (cause) {
      showAlert(notReadAgain(cause));
      return;
    }

    const locked = lockedMeanwhile(now.status);
    if (locked) {
      showAlert(locked);
      return;
    }

    const others = changedByOthers(event, now, form, unanswered);
    setEvent(now);
    setUnanswered(null);
    if (others.taken.length + others.kept.length > 0) {
      setForm((current) => ({ ...current, ...others.theirs }));
      showAlert(changedMeanwhile(others));
      return;
    }

    const changes = changesTo(now, eventId, form, photos);
    const told = whoIsTold(now, changes);
    if (told) showAlert(askToTell(told, () => void run(() => send(changes, now))));
    else await send(changes, now);
  };

  const asItIs = useMemo(() => eventEditFormFrom(event), [event]);
  const changed = changedParts(event, form, asItIs);
  const stillNeeded = eventEditMissing(form, changed);

  return {
    event,
    form,
    change: (part: Partial<EventEditForm>) => setForm((current) => ({ ...current, ...part })),
    changeWhen: (part: Partial<EventTimes>) =>
      setForm((current) => ({
        ...current,
        when: current.when && changeTimes(current.when, part, asItIs.when ?? current.when),
      })),
    changePlace: (part: Partial<EventPlace>) =>
      setForm((current) => ({
        ...current,
        place: current.place && changePlace(current.place, part, asItIs.place ?? current.place),
      })),
    photos,
    setPhotos,
    /** Whether there is something to save. After a save that nobody answered there may be. */
    isChanged: changed.length > 0 || hasPhotosLeft(event, photos) || unanswered !== null,
    stillNeeded,
    problem: stillNeeded.length > 0 ? null : eventEditProblem(form, changed),
    isSaving,
    save: () => void run(save),
  };
}
