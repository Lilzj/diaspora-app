/**
 * Reads a page again: when somebody asks for it, and once its owner is back from the edit screen (24 Dec 2026).
 *
 * For a page that loads through an effect, which takes `attempt` as one of the things it depends on. The edit screen
 * refreshes the query cache, which such a page does not read, so it went on showing the old price and photos until
 * somebody pulled it down. Only after an edit: on every focus it would load again each time a sheet closed over it.
 */
import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';

export function useReadAgain() {
  const [attempt, setAttempt] = useState(0);
  const isEditing = useRef(false);

  const readAgain = useCallback(() => setAttempt((count) => count + 1), []);

  const openEditor = useCallback((editRoute: string) => {
    isEditing.current = true;
    router.push(editRoute);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!isEditing.current) return;
      isEditing.current = false;
      readAgain();
    }, [readAgain])
  );

  return { attempt, readAgain, openEditor };
}
