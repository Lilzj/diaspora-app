import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { EmptyState, type EmptyStateAction } from './EmptyState';
import { type IconName } from './Icon';

import { palettes } from '@/design-system/tokens';

/** Something a list says in place of its rows, in the screen's own words. */
export interface ListMessage {
  /** An Ionicons glyph: "calendar-outline". */
  icon?: IconName;
  title: string;
  /** The sentence under the title. For an error, the server's own where it gave one. */
  message?: string | null;
  /** A next step: "Post a job", "Clear filters". Outlined unless it is the screen's one primary action. */
  action?: EmptyStateAction;
  /** For a test that finds this message by id, as the area components it replaces were found. */
  testID?: string;
}

/**
 * An empty list, said in the screen's words, drawn by `EmptyState`: a glyph in
 * a neutral disc, a title, one sentence, and a next step where there is one.
 * Title and sentence are read out as one.
 */
export function ListEmpty({ icon = 'albums-outline', title, message, action, testID }: ListMessage) {
  return <EmptyState icon={icon} title={title} message={message} actions={[action]} testID={testID} />;
}

/**
 * A list that could not be read. Never drawn as empty: "nothing here" after a
 * failed read is a claim about the list that nobody checked. Announced as one
 * alert; "Try again" comes first where the screen can offer it.
 */
export function ListError({
  icon = 'cloud-offline-outline',
  title,
  message,
  action,
  testID,
  onRetry,
}: ListMessage & { onRetry?: () => void }) {
  return (
    <EmptyState
      alert
      icon={icon}
      title={title}
      message={message}
      actions={[onRetry && { label: 'Try again', onPress: onRetry }, action]}
      testID={testID}
    />
  );
}

/** A list still being read, with nothing to show yet. Says so to a screen reader. */
export function ListLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} className="items-center py-12">
      <ActivityIndicator color={palettes.primary[500]} />
    </View>
  );
}

interface ListStateProps {
  /** The first read, with nothing yet to show. Nothing else is drawn while it lasts. */
  loading?: boolean;
  /** What a screen reader says while loading: "Loading guides". */
  loadingLabel?: string;
  /** Stands in for the spinner: the rows' skeleton, where a screen has one. */
  skeleton?: React.ReactNode;
  /**
   * The list could not be read. A message is drawn in the shared look; an
   * element is drawn as given, for an area's error that does more than say so
   * (FinancialErrorView offers Sign in, or Start verification). Pass it only
   * when there is nothing to show instead: rows already on screen stay there
   * when a refresh fails.
   */
  error?: ListMessage | React.ReactElement | null | false;
  /** Offered with a message error. A failed read with no way to try again is a dead end. */
  onRetry?: () => void;
  /** The list was read, and is empty. */
  isEmpty?: boolean;
  /** What an empty list says. A list empty for a reason (a filter) says the reason. */
  empty?: ListMessage;
  /** The rows. */
  children?: React.ReactNode;
}

/**
 * The three things a list says before it has rows: that it is loading, that it
 * could not load, and that there is nothing there. In that order, and only one.
 *
 * One component since 27 Nov 2026 (FARCH-007). List screens drew these
 * themselves, and the order drifted with the drawing: about forty lists said
 * "nothing here" when the read had failed, because the empty branch was the
 * only one there was, and others said it while the read was still in flight.
 * What differs on purpose between screens is the words; they come from each.
 */
export function ListState({
  loading,
  loadingLabel,
  skeleton,
  error,
  onRetry,
  isEmpty,
  empty,
  children,
}: ListStateProps) {
  if (loading) return skeleton ? <>{skeleton}</> : <ListLoading label={loadingLabel} />;

  if (error) {
    return React.isValidElement(error) ? error : <ListError {...error} onRetry={onRetry} />;
  }

  if (isEmpty && empty) return <ListEmpty {...empty} />;

  return <>{children}</>;
}
