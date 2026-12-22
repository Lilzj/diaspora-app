import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ScrollEndScrollView } from '@/components/ScrollEndNavigationMenu';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Button } from '@/components/Button';
import { useBottomInset } from '@/components/layout/bottom-inset';
import { exportMyData, type PersonalDataExport } from '@/lib/api/privacy-api';
import { Card } from '@/components/Card';
import { DataGroups } from '@/components/privacy/DataGroups';
import { shareDataFile } from '@/lib/platform/data-file';
import { summariseExport } from '@/lib/privacy/data-summary';
import { moduleLabel } from '@/lib/privacy/module-labels';
import { useNotification } from '@/providers/notification-provider';
import { useScreenGutter } from '@/components/layout/gutter';
import { dateTimeWords } from '@/lib/domain/date-words';

/**
 * Download My Data.
 *
 * ── Why this shows a summary before it shows the data ────────────────────────
 *
 * An export is a wall of JSON. Dropping it on somebody unannounced tells them
 * nothing about whether it is complete, which is the only question they actually
 * have. So the screen leads with what was found, part by part, and hands over the
 * file on a deliberate second tap.
 *
 * ── Why what is missing is on screen ─────────────────────────────────────────
 *
 * Three things can be missing from the file: what is held back, each with the
 * server's reason; a part that could not be read this time; and a part that cannot
 * take part in a download yet. Each is said in its own words. Without them this
 * screen would read as "here is everything Diaspora holds about you", which would
 * be false.
 *
 * ── Why sharing rather than saving ───────────────────────────────────────────
 *
 * The share sheet hands the file to whatever the member already uses — mail, notes,
 * a cloud drive — and keeps the platform out of the business of hosting a document
 * full of somebody's private messages at a URL. Nothing here says it was shared:
 * the phone does not tell the app whether anything was chosen.
 */
export default function DataExportScreen() {
  const gutter = useScreenGutter();
  const bottomInset = useBottomInset();
  const { showToast } = useNotification();

  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [data, setData] = useState<PersonalDataExport | null>(null);
  const [isSharing, setSharing] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setData(await exportMyData());
      setState('ready');
    } catch {
      setState('failed');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onShare = useCallback(async () => {
    if (!data) return;

    setSharing(true);
    const outcome = await shareDataFile(JSON.stringify(data, null, 2), data.generatedAt);
    setSharing(false);

    if (!outcome.ok) {
      showToast({
        type: 'error',
        title: 'Your data was not shared',
        message:
          outcome.reason === 'unavailable'
            ? 'This device has nothing to share files with.'
            : 'The file could not be made. Try again. If it happens again, free some space on your phone.',
      });
    }
  }, [data, showToast]);

  const summary = useMemo(() => (data ? summariseExport(data) : null), [data]);
  const uncovered = data?.modulesWithoutExportProvider ?? [];

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} className="flex-1 bg-surface-background">
      <ScreenHeader title="Download my data" />
      <ScrollEndScrollView
        className="flex-1 pt-4"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottomInset }}
      >
        {state === 'loading' && (
          <View className="items-center py-12">
            <ActivityIndicator />
            <Text className="text-content-muted mt-3">Gathering your data…</Text>
            <Text className="text-content-muted text-sm mt-1">This can take a minute or two.</Text>
          </View>
        )}

        {state === 'failed' && (
          <Card>
            <Text className="text-content-primary font-medium mb-1">
              We could not gather your data just now
            </Text>
            <Text className="text-content-muted text-sm mb-3">
              Nothing was changed. Try again in a moment.
            </Text>
            <Button label="Try again" onPress={load} />
          </Card>
        )}

        {state === 'ready' && data && summary && (
          <>
            {summary.unread.length > 0 && (
              <Card className="mb-6">
                <Text className="text-content-primary font-medium mb-1">What we could not read</Text>
                <Text className="text-content-muted text-sm mb-3 leading-5">
                  What you have in {summary.unread.join(', ')} is not in this file, because we could not
                  read it just now. Try again for a complete one.
                </Text>
                <Button label="Try again" variant="outline" onPress={load} />
              </Card>
            )}

            {/* The button comes before the lists: with real data they run to several screens. */}
            <Card className="mb-6">
              <Text className="text-content-primary font-semibold mb-1">
                {summary.records.toLocaleString()} record{summary.records === 1 ? '' : 's'} in your file
              </Text>
              <Text className="text-content-muted text-sm leading-5">
                What you added to Diaspora, and what it keeps about you. Anything left out is listed
                below, with the reason.
              </Text>
              <Button
                label="Share my data"
                size="lg"
                className="mt-4"
                onPress={onShare}
                isLoading={isSharing}
                accessibilityLabel="Share your data as a file"
              />
              <Text className="text-content-muted text-xs mt-3 leading-5">
                It can include private messages. Send it only to somewhere that is yours, such as your
                own email or cloud drive.
              </Text>
            </Card>

            <DataGroups title="In your file" groups={summary.held} />

            <DataGroups
              title="Not in your file"
              note="These are never part of a download, whether or not there are any about you. The reason is under each one."
              groups={summary.withheld}
            />

            {uncovered.length > 0 && (
              <Card>
                <Text className="text-content-primary font-medium mb-1">
                  What this file does not cover yet
                </Text>
                <Text className="text-content-muted text-sm leading-5">
                  Anything you have in {uncovered.map(moduleLabel).join(', ')} is not in this file.
                  Downloads do not include {uncovered.length === 1 ? 'that part' : 'those parts'} of
                  Diaspora yet.
                </Text>
              </Card>
            )}

            <Text className="text-content-muted text-xs text-center mt-4 leading-5">
              Generated {dateTimeWords(data.generatedAt)}. An export is a snapshot —
              anything you do after this moment is not in it.
            </Text>
          </>
        )}
      </ScrollEndScrollView>
    </SafeAreaView>
  );
}
