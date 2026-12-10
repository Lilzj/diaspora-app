// ─────────────────────────────────────────────────────────────────────────────
// Where the search sentence is wired (owner, 5 Nov 2026)
//
// The Home bar was a button that opened Discover empty. It now takes the
// sentence, reads it, finds its place, and opens Discover already filtered;
// Discover says what it understood and can clear it. The town names come from
// GeoNames, whose licence asks for credit.
// ─────────────────────────────────────────────────────────────────────────────

import { screenSource } from './support/screen-files';

const path = require('path') as { join(...s: string[]): string };

function source(...segments: string[]): string {
  // A screen is read whole: its route and every part it composes from (FSOLID-001).
  return screenSource(path.join(process.cwd(), 'src', ...segments));
}

describe('the Home search bar', () => {
  const home = source('app', '(tabs)', 'index.tsx');

  it('is a field the member types a sentence into and submits', () => {
    // A search field: `Input`'s search variant, which brings the search return
    // key, or a field that asks for it (visual audit Wave 2e).
    expect(home).toMatch(
      /<(?:TextInput|Input)\b[\s\S]*?(?:returnKeyType="search"|variant="search")[\s\S]*?onSubmitEditing=\{submitSearch\}/,
    );
    // The bar itself, under its tour spotlight, is the field and no longer a button.
    expect(home).toMatch(/spotlightKey="search_button"[^>]*>\s*<(?:View|Input)\b/);
  });

  it('the quick chips open the tab they name, not always Providers', () => {
    expect(home).toMatch(/label="Find Jobs"[^\n]*params: \{ tab: 'Jobs' \}/);
    expect(home).toMatch(/label="Find Housing"[^\n]*params: \{ tab: 'Housing' \}/);
    expect(home).toMatch(/label="Find Services"[^\n]*params: \{ tab: 'Providers' \}/);
  });

  it('says when the place is outside the member country, and opens nothing', () => {
    expect(home).toMatch(/search\.place\?\.kind === 'outside'/);
    expect(home).toContain('outsideMessage(');
    expect(home).toContain('testID="home-search-outside"');
    expect(home).toMatch(/Search in \$\{homeCountryName\} instead/);
    expect(home).toContain('searchAtHome(outsideNotice.search,');
  });

  it('reads the sentence, finds its place, and opens Discover with it', () => {
    expect(home).toContain('resolveSearch(readSearch(');
    expect(home).toContain('sentenceParams(search, String(Date.now()))');
    expect(home).toContain("pathname: '/(tabs)/discover'");
  });
});

describe('Discover', () => {
  const discover = source('app', '(tabs)', 'discover.tsx');

  it('reads the sentence from its route, and searches its place for this search only', () => {
    expect(discover).toContain('sentenceFromParams(params)');
    expect(discover).toContain('sentenceScope(sentence)');
    expect(discover).toMatch(/const scope = sentenceArea \?\? storeScope;/);
  });

  it('applies the filters the sentence named', () => {
    expect(discover).toContain('setBedroomsCount(read.minBedrooms)');
    expect(discover).toContain('setHomeTypes(read.homeTypes)');
    expect(discover).toContain('setSelectedJobType(read.jobType)');
    expect(discover).toMatch(/homeTypes,\s*\n\s*\}\),/);
  });

  it('says what it understood, and can clear it', () => {
    expect(discover).toContain('describeSentence(sentence,');
    expect(discover).toContain('accessibilityLabel="Clear this search"');
  });
});

describe('the credit GeoNames asks for', () => {
  it('is on the About screen', () => {
    const about = source('app', 'settings', 'about.tsx');

    expect(about).toContain('GeoNames');
    expect(about).toContain('CC BY 4.0');
  });
});
