/**
 * The member's words for the part of Diaspora that holds a set of their data (VI-069).
 *
 * Export and deletion report each data set with the backend module that owns it, by the module's
 * code name (`CommunityProgramme`, `Identity`). The screens printed those names as captions, so a
 * member deciding whether to delete their account read the platform's internal vocabulary. A
 * module this list does not know is still shown in words: its name split at its capitals.
 */
const LABELS: Record<string, string> = {
  Analytics: 'Activity statistics',
  Automation: 'Automations',
  AutomationDefinition: 'Automations',
  Bookmarks: 'Saved items',
  Community: 'Communities',
  CommunityLife: 'Community life',
  CommunityProgramme: 'Community programmes',
  Conversations: 'Messages',
  Creator: 'Creator Studio',
  Events: 'Events',
  Financial: 'Wallet and payments',
  GeographicIntelligence: 'Area statistics',
  Guides: 'Guides',
  Housing: 'Housing',
  Identity: 'Your account',
  Integrations: 'Connected apps',
  Jobs: 'Jobs',
  Location: 'Location',
  Marketplace: 'Marketplace',
  Media: 'Photos and files',
  Moderation: 'Reports and moderation',
  Notifications: 'Notifications',
  Providers: 'Service providers',
  Recommendations: 'Suggestions for you',
  Trust: 'Trust and safety',
  Verification: 'Verification',
};

/** `CommunityProgramme` → `Community programme`. */
function words(name: string): string {
  const spaced = name
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function moduleLabel(module: string): string {
  return LABELS[module] ?? words(module);
}
