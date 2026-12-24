/**
 * The app has words for everything a creator can be refused with — 24 Dec 2026.
 *
 * The creator pages told every refusal in the words of the payment pages, and nothing noticed:
 * nothing held the app to the codes that the server sends. This works them out from its source. For
 * each thing a creator can press, it starts at the handler that answers and collects every error
 * named there, and in every method called from there. It fails when one of them has no words in
 * `lib/creator/refusals.ts`, and when there are words that no press can meet.
 *
 * It also holds the refusals of the fixtures to the server's. Many had been made up.
 */
import { CREATOR_REFUSAL_WORDS } from '@/lib/creator/refusals';
import { CREATOR_REFUSALS } from '@/mocks/creator-refusals';
import { backendSourceRoot } from './support/backend-checkout';

// Required locally with narrow signatures, as the sibling drift checks do.
const { readdirSync, readFileSync }: {
  readdirSync(path: string, options: { withFileTypes: true }): { name: string; isDirectory(): boolean }[];
  readFileSync(path: string, encoding: string): string;
} = require('fs');
const join: (...parts: string[]) => string = require('path').join;

const BACKEND_SOURCE_ROOT = backendSourceRoot();
const describeAgainstBackend = BACKEND_SOURCE_ROOT === null ? describe.skip : describe;

/** What answers each press on a creator page. */
const HANDLERS = [
  'RedeemRewardCommandHandler',
  'AcknowledgeSignupBonusCommandHandler',
  'ClaimMilestoneCommandHandler',
  'JoinChallengeCommandHandler',
  'ClaimChallengeCommandHandler',
  'SaveGrantApplicationCommandHandler',
  'SubmitGrantApplicationCommandHandler',
  'WithdrawGrantApplicationCommandHandler',
  'CompleteLessonCommandHandler',
  'SubmitQuizCommandHandler',
  'AppealCreatorVerificationCommandHandler',
];

const TYPE = /^(?:public|internal) (?:\w+ )*(?:class|record|struct|interface) (\w+)/gm;
/** Indented once, so inside a type and not inside a method. */
const METHOD = /^ {4}(?:public|internal|private|protected)[^\n;={]*?\b(\w+)(?:<[^>\n]*>)?\(/gm;
/** What is called, and what it is called on. */
const CALL = /(?:(\w*)[!?)\]]*\s*\.\s*)?\b(\w+)(?:<[^>()\n]*>)?\(/g;

/** The source from each declaration to the next one. */
function cut(source: string, declaration: RegExp): { name: string; body: string }[] {
  const starts = [...source.matchAll(declaration)];
  return starts.map((start, i) => ({ name: start[1], body: source.slice(start.index, starts[i + 1]?.index) }));
}

function sourcesIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sourcesIn(path);
    // Without its comments, which name errors and methods too.
    return path.endsWith('.cs') ? [readFileSync(path, 'utf8').replace(/^\s*\/\/.*$/gm, '')] : [];
  });
}

function readServer(root: string) {
  const sources = sourcesIn(join(root, 'Diaspora.Modules.Creator'));
  const everything = sources.join('\n');
  const types = sources.flatMap((source) => cut(source, TYPE));
  const methods = types.flatMap((type) => cut(type.body, METHOD).map((method) => ({ ...method, type: type.name })));

  const statuses = Object.fromEntries(
    [
      ...readFileSync(join(root, 'Diaspora.Platform', 'Http', 'PlatformResults.cs'), 'utf8').matchAll(
        /ErrorType\.(\w+) => StatusCodes\.Status(\d+)/g
      ),
    ].map(([, kind, status]) => [kind, Number(status)])
  );
  const prefix = /const string Prefix = "([^"]*)"/.exec(everything)?.[1];
  const codes = Object.fromEntries(
    [...everything.matchAll(/const string (\w+) = Prefix \+ "([^"]*)"/g)].map(([, name, rest]) => [name, prefix + rest])
  );
  const errors: Record<string, [status: number, code: string, sentence: string]> = Object.fromEntries(
    [
      ...everything.matchAll(/Error (\w+) = Error\.(\w+)\(\s*CreatorErrorCodes\.(\w+),\s*"([^"]*)"\)/g),
    ].map(([, name, kind, code, sentence]) => [name, [statuses[kind], codes[code], sentence]])
  );

  /** The methods a call can mean: its own type's, or those of a type named like what it is called on. */
  function meantBy(type: string, receiver: string | undefined, name: string) {
    const all = methods.filter((method) => method.name === name);
    if (receiver === undefined) return all.filter((method) => method.type === type);
    const suffix = receiver.replace(/^_/, '').toLowerCase();
    const likely = all.filter((method) => method.type.toLowerCase().endsWith(suffix));
    return likely.length > 0 ? likely : all;
  }

  return {
    errors,

    /** The codes this handler can answer with. */
    codesOf(handler: string): string[] {
      const start = types.find((type) => type.name === handler);
      if (!start) throw new Error(`The server has no ${handler}. What answers that press now?`);

      const queue = [{ type: handler, body: start.body }];
      // Grows while it is read.
      for (const { type, body } of queue) {
        for (const [, receiver, name] of body.matchAll(CALL)) {
          for (const method of meantBy(type, receiver, name)) if (!queue.includes(method)) queue.push(method);
        }
      }
      const names = queue.flatMap(({ body }) => [...body.matchAll(/CreatorErrors\.(\w+)/g)].map(([, name]) => name));

      return [...new Set(names)].map((name) => {
        if (!errors[name]) throw new Error(`CreatorErrors.${name} is not written the way this test reads it.`);
        return errors[name][1];
      });
    },
  };
}

describeAgainstBackend('what a creator can be refused with', () => {
  let server: ReturnType<typeof readServer>;

  beforeAll(() => {
    server = readServer(BACKEND_SOURCE_ROOT as string);
  });

  it.each(HANDLERS)('%s has no answer that the app has no words for', (handler) => {
    expect(server.codesOf(handler).filter((code) => !CREATOR_REFUSAL_WORDS[code])).toEqual([]);
  });

  it('is all the app has words for', () => {
    const codes = HANDLERS.flatMap(server.codesOf);

    expect(Object.keys(CREATOR_REFUSAL_WORDS).filter((code) => !codes.includes(code))).toEqual([]);
  });

  it("is what the fixtures refuse with: the server's status, code and sentence", () => {
    expect(server.errors).toMatchObject(CREATOR_REFUSALS);
  });
});
