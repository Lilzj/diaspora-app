/**
 * How a member reads one of the app's own fixed values: in sentence case, the
 * owner's rule of 17 Dec 2026.
 *
 * The values themselves do not change. 'Like New' is still what a listing's
 * condition is compared with, saved in a draft as and mapped to the contract's
 * `LikeNew`; 'Naming Ceremony' is still the key the events catalogue looks up.
 * Only what is drawn reads "Like new" and "Naming ceremony".
 *
 * A value missing from the table is drawn as it is. A cause or a category the
 * server stored from elsewhere may hold a name, and a name is not ours to recase.
 */
export const VALUE_WORDS: Readonly<Record<string, string>> = {
  // A listing's condition and intent: marketplace create, swap, filters, detail.
  'Like New': 'Like new',
  'Very Good': 'Very good',
  'Buying Request': 'Buying request',
  'Giving Away': 'Giving away',
  'Exchange / Swap': 'Exchange / swap',

  // A home's furnishing and availability: housing filters, cards and the wizard.
  'Partially Furnished': 'Partially furnished',
  'Available Now': 'Available now',
  'Available This Week': 'Available this week',
  'Available Next Month': 'Available next month',
  'Custom Date': 'Custom date',

  // Event categories: the events screen's chips.
  'Naming Ceremony': 'Naming ceremony',
  'Football Match': 'Football match',
  'Comedy Show': 'Comedy show',
  'Career Fair': 'Career fair',
  'Job Fair': 'Job fair',
  'Business Seminar': 'Business seminar',
  'Church Program': 'Church program',
  'Mosque Event': 'Mosque event',
  'Bible Study': 'Bible study',
  'Prayer Meeting': 'Prayer meeting',
  'Youth Program': 'Youth program',
  'Cultural Festival': 'Cultural festival',
  'Independence Celebration': 'Independence celebration',
  'Food Festival': 'Food festival',
  'Volunteer Activity': 'Volunteer activity',
  'Charity Event': 'Charity event',
  'Embassy Event': 'Embassy event',
  'Student Orientation': 'Student orientation',

  // Organisation categories: the directory's chips and a membership's card.
  'Student Associations': 'Student associations',
  'Professional Associations': 'Professional associations',
  'Community Centres': 'Community centres',
  'Immigration Consultants': 'Immigration consultants',
  'Cultural Organizations': 'Cultural organizations',
  'Sports Clubs': 'Sports clubs',
  'Business Associations': 'Business associations',
  'Volunteer Organizations': 'Volunteer organizations',

  // A campaign's category and a volunteering cause: their detail screens and cards.
  'Community Project': 'Community project',
  'Legal Support': 'Legal support',
  'Disaster Relief': 'Disaster relief',
  'Community Events': 'Community events',
  'Elder Care': 'Elder care',
};

/** The words a member reads for `value`: the table's, or the value itself. */
export function valueWords(value: string): string {
  return VALUE_WORDS[value] ?? value;
}

/**
 * The noun for a count: singular for one, plural otherwise ("1 supporter", "0
 * supporters", "−1 point"). Only the noun: the caller draws the number in its
 * own format, so `toLocaleString` and `formatCount` stay where they are.
 *
 * The device pass of 18 Dec 2026 read "1 members", "1 supporters" and "1 mins
 * left": about 80 counts were drawn with a plural written after them.
 */
export function countNoun(count: number | null | undefined, singular: string, plural = `${singular}s`): string {
  return Math.abs(Number(count)) === 1 ? singular : plural;
}
