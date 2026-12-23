/**
 * The fixture lets a creator's application do what the server lets it do — 23 Dec 2026.
 *
 * The fixtures took a submission in every state. The server takes one from a draft, or from an
 * application it has asked more about, so every test agreed with a page on which no creator could
 * apply. `mocks/creator-verification.ts` now copies the server's moves and its refusals. This reads
 * both from its source, and fails when a copy no longer matches.
 */
import { CREATOR_VERIFICATION_MOVES, CREATOR_VERIFICATION_REFUSALS } from '@/mocks/creator-verification';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const readFileSync: (path: string, encoding: string) => string = require('fs').readFileSync;
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

const creatorModule = (...file: string[]) =>
  readFileSync(join(BACKEND_SOURCE_ROOT as string, 'Diaspora.Modules.Creator', ...file), 'utf8');

/** The status each kind of error is answered with, from `PlatformResults.cs`. */
const STATUS: Record<string, number> = { NotFound: 404, Conflict: 409 };

describeAgainstBackend("a creator's application, as the fixture answers it", () => {
  it('goes where the server lets it go', () => {
    const source = creatorModule('Domain', 'Policies', 'CreatorVerificationTransitions.cs');
    const moves = [...source.matchAll(/\[CreatorVerificationState\.(\w+)\]\s*=\s*\[([^\]]*)\]/g)].map(
      ([, from, targets]) => [from, [...targets.matchAll(/CreatorVerificationState\.(\w+)/g)].map(([, to]) => to)]
    );

    expect(Object.fromEntries(moves)).toEqual(CREATOR_VERIFICATION_MOVES);
  });

  it("is refused with the server's status, code and sentence", () => {
    const source = creatorModule('CreatorErrorCodes.cs');
    const prefix = /const string Prefix = "([^"]*)"/.exec(source)?.[1];
    const codes = Object.fromEntries(
      [...source.matchAll(/const string (\w+) = Prefix \+ "([^"]*)"/g)].map(([, name, rest]) => [name, prefix + rest])
    );
    const refusals = [
      ...creatorModule('Domain', 'Errors', 'CreatorErrors.cs').matchAll(
        /Error (\w+) = Error\.(\w+)\(\s*CreatorErrorCodes\.(\w+),\s*"([^"]*)"\)/g
      ),
    ].map(([, name, kind, code, sentence]) => [name, [STATUS[kind], codes[code], sentence]]);

    expect(Object.fromEntries(refusals)).toMatchObject(CREATOR_VERIFICATION_REFUSALS);
  });
});
