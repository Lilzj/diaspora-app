// ─────────────────────────────────────────────────────────────────────────────
// A pinned footer that can be empty takes the tab bar away (16 Dec 2026)
//
// `CommunityScreen` pins whatever `footer` it is given and turns the bottom
// navigation off. "Your membership" handed it a `View` holding only conditional
// children, a payment button or a renewal button, so an active free membership
// got an empty bar where the tab bar had been (Wave 5 finding 45, seen on a
// device in both themes). The occurrence and volunteer screens had the same
// shape.
//
// Footers are now built with `pinnedFooter`, which returns null when nothing
// is in them. This suite holds the rule for every screen: a CommunityScreen
// footer may not be a bare `View` whose every child is a `{…}` expression.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { Text, View } from 'react-native';
import { pinnedFooter } from '@/components/community/pinned-footer';
import { screenFiles, sourceOf } from './support/screen-files';
import { blankComments } from './support/source-text';

/** The `footer={…}` given to the CommunityScreen in a file, without its braces, or null. */
function communityFooter(source: string): string | null {
  const screen = source.indexOf('<CommunityScreen');
  if (screen < 0) return null;
  const at = source.indexOf('footer={', screen);
  if (at < 0) return null;

  let depth = 0;
  for (let i = at + 'footer='.length; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) return source.slice(at + 'footer={'.length, i);
  }
  return null;
}

/** The children of the attribute-less `<View>` opening at `openAt`, up to its own `</View>`. */
function viewChildren(text: string, openAt: number): string {
  const start = openAt + '<View>'.length;
  let braces = 0;
  let depth = 1;

  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (c === '{') braces++;
    else if (c === '}') braces--;
    else if (braces === 0 && text.startsWith('</View>', i)) {
      if (--depth === 0) return text.slice(start, i);
    } else if (braces === 0 && text.startsWith('<View', i) && /[\s>]/.test(text[i + 5])) {
      // An unconditional View inside this one: find the end of its opening tag.
      let j = i + 5;
      let inner = 0;
      while (j < text.length && !(inner === 0 && text[j] === '>')) {
        if (text[j] === '{') inner++;
        else if (text[j] === '}') inner--;
        j++;
      }
      if (text[j - 1] !== '/') depth++;
      i = j;
    }
  }
  return text.slice(start);
}

/**
 * Whether a wrapper's children can all come out empty together: no element
 * outside the braces, and every `{…}` able to yield nothing. A chain that ends
 * `: null` (or undefined, or false) can; so can a bare `&&`. A ternary whose
 * last branch is an element cannot: something renders whichever way it goes.
 */
function canRenderNothing(children: string): boolean {
  let braces = 0;
  let outside = '';
  let expression = '';
  const expressions: string[] = [];
  for (const c of children) {
    if (c === '{') {
      if (braces++ > 0) expression += c;
    } else if (c === '}') {
      if (--braces === 0) {
        expressions.push(expression.trim());
        expression = '';
      } else {
        expression += c;
      }
    } else if (braces === 0) {
      outside += c;
    } else {
      expression += c;
    }
  }
  if (/<[A-Z]/.test(outside)) return false;

  return expressions.every(
    (each) => /:\s*(null|undefined|false)\s*$/.test(each) || (each.includes('&&') && !each.includes('?'))
  );
}

/** The bare `<View>` wrappers in a footer that can render with nothing in them. */
function emptiableWrappers(footer: string): number {
  let count = 0;
  for (let at = footer.indexOf('<View>'); at >= 0; at = footer.indexOf('<View>', at + 1)) {
    if (canRenderNothing(viewChildren(footer, at))) count++;
  }
  return count;
}

function wrappersIn(footer: string): number {
  return footer.split('<View>').length - 1;
}

const FOOTERS = screenFiles()
  .map((file) => ({ file, footer: communityFooter(blankComments(sourceOf(file))) }))
  .filter((entry): entry is { file: string; footer: string } => entry.footer !== null);

describe('a CommunityScreen footer is never a wrapper that can be empty', () => {
  it('finds the footers it guards', () => {
    // A sweep that finds nothing passes. Sixteen screens pin a footer today, and
    // ten of them still stack an error and a button in a bare View.
    expect(FOOTERS.length).toBeGreaterThanOrEqual(15);
    expect(FOOTERS.reduce((sum, { footer }) => sum + wrappersIn(footer), 0)).toBeGreaterThanOrEqual(8);
  });

  it('tells an empty-able wrapper from one that always holds a button', () => {
    const emptiable = `cond ? (<View>{err ? (<View className="mb-3"><E /></View>) : null}{a ? <A /> : b ? <B /> : null}</View>) : null`;
    const alwaysFull = `cond ? (<View>{err ? <E /> : null}<PrimaryButton label="Go" onPress={() => go()} /></View>) : null`;
    const nestedFull = `<View><View className="x">{a ? <A /> : null}</View></View>`;
    const eitherWay = `cond ? (<View>{err ? <E /> : null}{canVote ? (<Vote />) : (<Refusal />)}</View>) : null`;
    const bareAnd = `<View>{err && <E />}{a && <A />}</View>`;
    const pinned = `cond ? pinnedFooter(err ? <E /> : null, a ? <A /> : null) : null`;

    expect(emptiableWrappers(emptiable)).toBe(1);
    expect(emptiableWrappers(alwaysFull)).toBe(0);
    expect(emptiableWrappers(nestedFull)).toBe(0);
    expect(emptiableWrappers(eitherWay)).toBe(0);
    expect(emptiableWrappers(bareAnd)).toBe(1);
    expect(emptiableWrappers(pinned)).toBe(0);
  });

  it('has none on any screen: build such a footer with pinnedFooter', () => {
    const offences = FOOTERS.filter(({ footer }) => emptiableWrappers(footer) > 0).map(({ file }) =>
      file.slice(process.cwd().length + 1)
    );

    expect(offences).toEqual([]);
  });
});

describe('pinnedFooter', () => {
  it('is nothing when every part is absent, so the screen keeps its tab bar', () => {
    expect(pinnedFooter(null, undefined, false, '')).toBeNull();
    expect(pinnedFooter()).toBeNull();
  });

  it('stacks the parts that are present, in order', () => {
    const footer = pinnedFooter(null, <Text>error</Text>, false, <Text>button</Text>);

    expect(footer?.type).toBe(View);
    const children = React.Children.toArray((footer?.props as { children?: React.ReactNode }).children);
    expect(children.map((child) => (child as React.ReactElement<{ children: string }>).props.children)).toEqual([
      'error',
      'button',
    ]);
  });
});
