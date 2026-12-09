/**
 * Every overlay is a `Sheet`, a `Dialog` or a `ModalScreen` — visual audit, Wave 2.
 *
 * The audit counted 32 raw `<Modal>`s beside 11 shared overlays (VI-023). At the
 * start of Wave 2b, 31 remained, with ten scrim values between them
 * (`bg-black/40`, `/50`, `/60`, `rgba(0,0,0,0.35)` …). Each drew its own card,
 * handle, header and close control. Each also decided its own Back handling,
 * safe areas and keyboard behaviour, and three of them had no Back handling.
 *
 * `components/overlays/AppModal.tsx` decides all of that once. This test holds
 * that nothing else opens a React Native `Modal`. It checks the import, so a
 * renamed import (`Modal as RNModal`) and a namespace (`<RN.Modal>`) are caught
 * too. The scrim then follows: the only one left is the primitives' own, which
 * reads the `scrim` token.
 */
import { withoutComments } from '@/lib/__tests__/support/source-text';

/* eslint-disable @typescript-eslint/no-require-imports */
const ts = require('typescript') as typeof import('typescript');
const fs = require('fs') as {
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory: () => boolean }[];
  readFileSync: (p: string, enc: string) => string;
};
const path = require('path') as {
  join: (...parts: string[]) => string;
  relative: (from: string, to: string) => string;
  sep: string;
};

const SRC = path.join(process.cwd(), 'src');
const HOME = 'components/overlays/AppModal.tsx';

interface Source {
  name: string;
  code: string;
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return ['__tests__', 'mocks'].includes(entry.name) ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const FILES: Source[] = sourceFiles(SRC).map((file) => ({
  name: path.relative(SRC, file).split(path.sep).join('/'),
  code: fs.readFileSync(file, 'utf8'),
}));

/** `file:line` for every React Native `Modal` opened outside the primitives. */
function rawModals(files: Source[] = FILES): string[] {
  return files.flatMap(({ name, code }) => {
    if (name === HOME) return [];
    const source = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found: string[] = [];
    const at = (node: import('typescript').Node) =>
      `${name}:${source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1}`;

    const visit = (node: import('typescript').Node) => {
      // `import { Modal } from 'react-native'`, renamed or not.
      if (
        ts.isImportDeclaration(node) &&
        ts.isStringLiteral(node.moduleSpecifier) &&
        node.moduleSpecifier.text === 'react-native' &&
        node.importClause?.namedBindings &&
        ts.isNamedImports(node.importClause.namedBindings) &&
        node.importClause.namedBindings.elements.some((element) => (element.propertyName ?? element.name).text === 'Modal')
      ) {
        found.push(at(node));
      }
      // `<RN.Modal>` through a namespace import.
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && /\.Modal$/.test(node.tagName.getText(source))) {
        found.push(at(node));
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return found;
  });
}

describe('overlays', () => {
  it('all come through Sheet, Dialog or ModalScreen: nothing else opens a Modal', () => {
    expect(rawModals()).toEqual([]);
  });

  it('share one scrim, the scrim token', () => {
    const home = FILES.find((file) => file.name === HOME);
    expect(home).toBeDefined();
    const code = withoutComments(home!.code);
    expect(code).toContain('tokens.color.scrim');
    expect(code).not.toMatch(/bg-black\/\d+|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,/);
  });
});

// A guard that finds nothing passes. These show it read the app and can find a
// Modal in each form it takes.
describe('the overlay guard', () => {
  it('read the whole app', () => {
    expect(FILES.length).toBeGreaterThan(300);
    expect(FILES.some((file) => file.name === HOME)).toBe(true);
  });

  it('finds a Modal however it is imported', () => {
    const sample = (code: string): Source[] => [{ name: 'app/sample.tsx', code }];
    expect(rawModals(sample("import { Modal, View } from 'react-native';"))).toHaveLength(1);
    expect(rawModals(sample("import { Modal as RNModal } from 'react-native';"))).toHaveLength(1);
    expect(rawModals(sample("import * as RN from 'react-native';\nconst x = <RN.Modal visible />;"))).toHaveLength(1);
  });

  it('leaves the primitives and other imports alone', () => {
    expect(rawModals([{ name: HOME, code: "import { Modal } from 'react-native';" }])).toEqual([]);
    expect(rawModals([{ name: 'app/sample.tsx', code: "import { Sheet } from '@/components/overlays/AppModal';" }])).toEqual([]);
  });
});
