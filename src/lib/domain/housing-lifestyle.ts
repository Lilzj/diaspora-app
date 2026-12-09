/**
 * The lifestyle matches a housing listing can carry, and how one is drawn.
 *
 * The housing wizard offers these (`components/screens/housing-create`), and a
 * listing's page and card show the ones it has. They live here rather than in
 * the wizard so that a page showing a listing does not reach into the wizard.
 */
import type { IconName } from '@/components/Icon';
import { splitLeadingEmoji } from '@/lib/platform/served-icon';

export const LIFESTYLE_OPTIONS: { label: string; icon: IconName; value: string }[] = [
  { label: 'Student Friendly', icon: 'school-outline', value: 'Student Friendly' },
  { label: 'Family Friendly', icon: 'happy-outline', value: 'Family Friendly' },
  { label: 'Women Preferred', icon: 'female-outline', value: 'Women Preferred' },
  { label: 'Remote Worker Friendly', icon: 'laptop-outline', value: 'Remote Worker Friendly' },
  { label: 'Quiet Environment', icon: 'moon-outline', value: 'Quiet Environment' },
  { label: 'Shared Living', icon: 'home-outline', value: 'Shared Living' },
  { label: 'Non-Smoking Home', icon: 'ban-outline', value: 'Non-Smoking Home' },
  { label: 'Pet Friendly', icon: 'paw-outline', value: 'Pet Friendly' },
  { label: 'Parking Available', icon: 'car-outline', value: 'Parking Available' },
];

/**
 * A lifestyle match as a listing carries it, split into its words and its icon.
 *
 * Older data spells a match with a leading emoji; the page and the card split it
 * at the first space and printed the first word as the icon, so a plain
 * "Student Friendly" would have shown "Student" as an icon. The emoji is dropped
 * rather than drawn (Wave 2c), the icon comes from the option the words match,
 * and a match this list does not know shows its words alone.
 */
export function lifestyleBadge(match: string): { label: string; icon?: IconName } {
  const { text } = splitLeadingEmoji(match);
  return { label: text, icon: LIFESTYLE_OPTIONS.find((option) => option.value === text)?.icon };
}
