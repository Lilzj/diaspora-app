// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Automation components (Frontend Phase 18)
//
// The single import point, matching the convention every other component
// directory in this codebase follows.
// ─────────────────────────────────────────────────────────────────────────────

export {
  AutomationGapNotice,
  SimulationMarker,
  AutomationStatusBadge,
  RunStatusBadge,
  SupportBadge,
  isLimitedSupport,
  AutomationErrorNotice,
  DependencyList,
} from './AutomationNotices';
export type {
  AutomationGapNoticeProps,
  SimulationMarkerProps,
  AutomationStatusBadgeProps,
  RunStatusBadgeProps,
  SupportBadgeProps,
  AutomationErrorNoticeProps,
  DependencyListProps,
} from './AutomationNotices';

export { AutomationRow, SavedSearchRow } from './AutomationRow';
export type { AutomationRowProps, SavedSearchRowProps } from './AutomationRow';

export {
  TriggerPicker,
  ConditionEditor,
  CountryValueEditor,
  ActionPicker,
  ScheduleEditor,
} from './BuilderControls';
export type {
  TriggerPickerProps,
  ConditionEditorProps,
  ActionPickerProps,
  ScheduleEditorProps,
} from './BuilderControls';

export { BuilderQuestions } from './BuilderQuestions';
export type { BuilderQuestionsProps } from './BuilderQuestions';

export {
  AutomationPreviewCard,
  AudienceCard,
  BackendGapBanner,
  SimulationResult,
} from './AutomationPreview';
export type {
  AutomationPreviewCardProps,
  AudienceCardProps,
  BackendGapBannerProps,
  SimulationResultProps,
} from './AutomationPreview';

export { AutomationTestButton } from './AutomationTestButton';
export type { AutomationTestButtonProps } from './AutomationTestButton';

export { RunRow, RunDetail, DeduplicationNotice } from './ExecutionViews';
export type { RunRowProps, RunDetailProps } from './ExecutionViews';

export { ScopePicker, SCOPE_PRESENTATION } from './ScopePicker';
export type { ScopePickerProps } from './ScopePicker';

export { GroupScopeHeader, NoGroupYet, OrganizationChoice } from './GroupScope';

export { EventReminderButton, SaveSearchButton } from './ContextualAutomation';
export type {
  EventReminderButtonProps,
  SaveSearchButtonProps,
} from './ContextualAutomation';

export { TestSubjectPicker, subjectKindForTrigger } from './TestSubjectPicker';
export type { TestSubjectPickerProps } from './TestSubjectPicker';
