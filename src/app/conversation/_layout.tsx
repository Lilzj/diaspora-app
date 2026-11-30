import { Stack } from 'expo-router';
import { RequireMember } from '@/components/RequireMember';

/**
 * The conversation stack.
 *
 * Deliberately not protected from screen capture (FSEC-008, decided 30 Nov
 * 2026): members screenshot messages, including to keep evidence of abuse.
 * `hooks/screen-capture.ts` says what is protected.
 */
export default function ConversationLayout() {
  return (
    <RequireMember>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="[id]" options={{ headerShown: false }} />
        <Stack.Screen name="request" options={{ headerShown: false }} />
        <Stack.Screen name="blocked" options={{ headerShown: false }} />
        <Stack.Screen name="archived" options={{ headerShown: false }} />
        <Stack.Screen name="media/[id]" options={{ headerShown: false }} />
      </Stack>
    </RequireMember>
  );
}
