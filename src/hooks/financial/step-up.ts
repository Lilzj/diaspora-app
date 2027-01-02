// Financial hooks: a code from the phone before money moves. ./index.ts is the overview of the whole module.

import { useCallback, useEffect, useRef, useState } from 'react';
import { stepUpScopeOf } from '@/lib/transport/financial-errors';

/** What a code is asked for, and the how-manieth time: each time it is asked for, a new code is sent. */
export interface StepUpRequest {
  scope: string;
  turn: number;
}

/**
 * Runs something the server may want a code for first.
 *
 * `run` does it. When the server refuses because it wants a code, `sheet` opens (`StepUpSheet`), and
 * once the code is confirmed the same thing is done again. It resolves with null when the member
 * closed the sheet: nothing was done, and there is nothing to report. Any other refusal is thrown.
 *
 * What needs a code is the server's to say, so nothing here lists it.
 */
export function useStepUp() {
  const [request, setRequest] = useState<StepUpRequest | null>(null);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);
  const isGone = useRef(false);

  const settle = useCallback((confirmed: boolean) => {
    const resolve = answer.current;
    answer.current = null;
    resolve?.(confirmed);
  }, []);

  const onDone = useCallback(
    (confirmed: boolean) => {
      setRequest(null);
      settle(confirmed);
    },
    [settle]
  );

  // Whoever leaves the page has confirmed nothing.
  useEffect(() => {
    isGone.current = false;
    return () => {
      isGone.current = true;
      settle(false);
    };
  }, [settle]);

  const run = useCallback(
    async <T>(action: () => Promise<T>): Promise<T | null> => {
      for (let turn = 1; ; turn += 1) {
        try {
          return await action();
        } catch (cause) {
          const wanted = stepUpScopeOf(cause);
          if (!wanted) throw cause;
          if (isGone.current) return null;

          settle(false);
          const confirmed = await new Promise<boolean>((resolve) => {
            answer.current = resolve;
            setRequest({ scope: wanted, turn });
          });
          if (!confirmed) return null;
        }
      }
    },
    [settle]
  );

  return { run, sheet: { request, onDone } };
}
