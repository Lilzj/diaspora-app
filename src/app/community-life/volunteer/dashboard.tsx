// ─────────────────────────────────────────────────────────────────────────────
// Volunteer dashboard (§20)
//
// My applications, upcoming assignments, hours, completed opportunities,
// certificates, skills and history.
//
// The hours figure is `Sourced` and marked simulated, and the screen says why:
// §34 forbids inventing an impact metric, and an hour nobody confirmed is not a
// fact about the world. Only organizer-confirmed hours count towards it.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design-system';
import {
  Card,
  ChipRow,
  CommunityScreen,
  CommunityStatusBadge,
  EmptyState,
  InlineRefusal,
  PrimaryButton,
  Section,
  SimulatedFigure,
  Stat,
  readableDate,
} from '@/components/community';
import { ListState } from '@/components/ListState';
import {
  useMyAssignments,
  useMyVolunteerApplications,
  useVolunteerHours,
} from '@/hooks/community-life';
import { describeVolunteerApplication, describeVolunteerAssignment } from '@/lib/domain/community-state';
import { Icon } from '@/components/Icon';
import { Gutter } from '@/components/layout/gutter';
import { countNoun } from '@/lib/domain/value-words';
import { monthWords, spokenDate, timeWords } from '@/lib/domain/date-words';

type Tab = 'applications' | 'assignments' | 'impact';

export default function VolunteerDashboardScreen() {
  const { tokens } = useTheme();
  const [tab, setTab] = useState<Tab>('applications');

  const { data: applications, isLoading, isError, error, refetch } =
    useMyVolunteerApplications();
  // Not the read the shell watches: the shifts tab draws its own first load and failure.
  const assignmentsRead = useMyAssignments();
  const assignments = assignmentsRead.data;
  const { summary } = useVolunteerHours();

  const grouped = useMemo(
    () => ({
      live: applications.filter((a) =>
        ['Pending', 'Waitlisted', 'Approved', 'Draft'].includes(a.status)
      ),
      past: applications.filter((a) =>
        ['Rejected', 'Withdrawn', 'Cancelled', 'Completed'].includes(a.status)
      ),
      upcoming: assignments.filter((a) =>
        ['Assigned', 'Confirmed', 'CheckedIn'].includes(a.status)
      ),
      done: assignments.filter((a) => ['Completed', 'NoShow', 'Cancelled'].includes(a.status)),
    }),
    [applications, assignments]
  );

  return (
    <CommunityScreen
      title="My volunteering"
      load={{ isLoading, error: isError ? error : null, onRetry: refetch, onRefresh: refetch }}
    >
      <Gutter className="pt-4">
        <ChipRow
          accessibilityLabel="Dashboard sections"
          options={[
            { value: 'applications' as const, label: `Applications (${grouped.live.length})` },
            { value: 'assignments' as const, label: `Shifts (${grouped.upcoming.length})` },
            { value: 'impact' as const, label: 'My impact' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </Gutter>

      {/* ── Applications ──────────────────────────────────────────────────── */}
      {tab === 'applications' ? (
        <>
          <Gutter className="mt-4">
            {/* The shell draws this read's loading and error; the list says when it is empty. */}
            <ListState
              isEmpty={applications.length === 0}
              empty={{
                icon: 'hand-left-outline',
                title: 'No applications yet',
                message: 'When you apply to volunteer, you can follow the decision here.',
                // No button: "Find something to help with" is the primary action below, and
                // the empty state explains rather than repeating it (VI-054).
              }}
            >
              {grouped.live.length > 0 ? (
                <>
                  <Text
                    accessibilityRole="header"
                    style={{ color: tokens.color.text.primary }}
                    className="text-sm font-bold tracking-tight mb-2.5"
                  >
                    In progress
                  </Text>
                  {grouped.live.map((application) => (
                    <View key={application.applicationId} className="mb-2.5">
                      <Card
                        onPress={() =>
                          router.push(
                            `/community-life/volunteer/${application.opportunityId}` as never
                          )
                        }
                        accessibilityLabel={`${application.opportunityTitle}, with ${application.organizationName}. ${describeVolunteerApplication(application.status).label}.${
                          application.waitlistPosition
                            ? ` Number ${application.waitlistPosition} on the list.`
                            : ''
                        }`}
                        accessibilityHint="Opens the opportunity"
                      >
                        <View className="flex-row items-start">
                          <View className="flex-1 pr-3">
                            <Text
                              style={{ color: tokens.color.text.primary }}
                              className="text-xs font-bold tracking-tight"
                              numberOfLines={2}
                            >
                              {application.opportunityTitle}
                            </Text>
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-bold mt-0.5"
                            >
                              {application.organizationName}
                              {application.submittedAt
                                ? ` · sent ${readableDate(application.submittedAt)}`
                                : ''}
                            </Text>
                            {application.decisionReason ? (
                              <Text
                                style={{ color: tokens.color.text.secondary }}
                                className="text-[11px] font-semibold mt-1.5 leading-relaxed"
                              >
                                {application.decisionReason}
                              </Text>
                            ) : null}
                          </View>
                          <CommunityStatusBadge
                            state={describeVolunteerApplication(application.status)}
                            size="small"
                          />
                        </View>
                      </Card>
                    </View>
                  ))}
                </>
              ) : null}
            </ListState>
          </Gutter>

          {grouped.past.length > 0 ? (
            <Section title="Past applications">
              <Gutter>
                {grouped.past.map((application) => (
                  <View key={application.applicationId} className="mb-2.5">
                    <Card>
                      <View className="flex-row items-center">
                        <View className="flex-1 pr-3">
                          <Text
                            style={{ color: tokens.color.text.primary }}
                            className="text-xs font-bold"
                            numberOfLines={1}
                          >
                            {application.opportunityTitle}
                          </Text>
                          <Text
                            style={{ color: tokens.color.text.placeholder }}
                            className="text-[11px] font-semibold mt-0.5"
                          >
                            {application.organizationName}
                          </Text>
                        </View>
                        <CommunityStatusBadge
                          state={describeVolunteerApplication(application.status)}
                          size="small"
                        />
                      </View>
                    </Card>
                  </View>
                ))}
              </Gutter>
            </Section>
          ) : null}
        </>
      ) : null}

      {/* ── Assignments ───────────────────────────────────────────────────── */}
      {tab === 'assignments' ? (
        <>
          <Gutter className="mt-4">
            {/* Both of these used to read as "No shifts yet". */}
            <ListState
              loading={assignmentsRead.isLoading}
              loadingLabel="Loading your shifts"
              error={
                assignmentsRead.isError && assignments.length === 0
                  ? { title: 'Shifts could not be loaded', message: assignmentsRead.error?.message }
                  : null
              }
              onRetry={assignmentsRead.refetch}
              isEmpty={assignments.length === 0}
              empty={{
                icon: 'clipboard-outline',
                title: 'No shifts yet',
                message: 'Once an organiser approves you and puts you on a shift, it will show up here.',
              }}
            >
              {grouped.upcoming.length > 0 ? (
                <>
                  <Text
                    accessibilityRole="header"
                    style={{ color: tokens.color.text.primary }}
                    className="text-sm font-bold tracking-tight mb-2.5"
                  >
                    Coming up
                  </Text>
                  {grouped.upcoming.map((assignment) => (
                    <View key={assignment.assignmentId} className="mb-2.5">
                      <Card
                        accessibilityLabel={`${assignment.opportunityTitle}, ${assignment.shiftLabel ?? 'shift'}, ${spokenDate(assignment.date, { weekday: true })}, ${timeWords(assignment.startTime)} to ${timeWords(assignment.endTime)}. ${describeVolunteerAssignment(assignment.status).label}.`}
                      >
                        <View className="flex-row items-start">
                          <Card
                            variant="elevated"
                            padding="none"
                            className="w-12 items-center py-2"
                          >
                            <Text
                              style={{ color: tokens.color.text.primary }}
                              className="text-base font-bold tracking-tight"
                            >
                              {assignment.date.slice(8, 10)}
                            </Text>
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-bold uppercase tracking-widest"
                            >
                              {monthWords(assignment.date)}
                            </Text>
                          </Card>

                          <View className="flex-1 ml-3">
                            <Text
                              style={{ color: tokens.color.text.primary }}
                              className="text-xs font-bold tracking-tight"
                              numberOfLines={2}
                            >
                              {assignment.opportunityTitle}
                            </Text>
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-bold mt-0.5"
                            >
                              {assignment.shiftLabel ?? 'Shift'} · {timeWords(assignment.startTime)} –{' '}
                              {timeWords(assignment.endTime)}
                            </Text>
                            <View className="flex-row items-center mt-1">
                              <Icon name="location-outline" size="xs" tone="muted" />
                              <Text
                                style={{ color: tokens.color.text.placeholder }}
                                className="text-[11px] font-semibold ml-0.5"
                                numberOfLines={1}
                              >
                                {assignment.location.areaName}, {assignment.location.cityName}
                              </Text>
                            </View>
                            <View className="mt-2">
                              <CommunityStatusBadge
                                state={describeVolunteerAssignment(assignment.status)}
                                size="small"
                              />
                            </View>
                          </View>
                        </View>
                      </Card>
                    </View>
                  ))}
                </>
              ) : null}
            </ListState>
          </Gutter>

          {grouped.done.length > 0 ? (
            <Section title="Completed">
              <Gutter>
                {grouped.done.map((assignment) => (
                  <View key={assignment.assignmentId} className="mb-2.5">
                    <Card>
                      <View className="flex-row items-center">
                        <View className="flex-1 pr-3">
                          <Text
                            style={{ color: tokens.color.text.primary }}
                            className="text-xs font-bold"
                            numberOfLines={1}
                          >
                            {assignment.opportunityTitle}
                          </Text>
                          <Text
                            style={{ color: tokens.color.text.placeholder }}
                            className="text-[11px] font-semibold mt-0.5"
                          >
                            {readableDate(assignment.date)}
                            {assignment.confirmedHours
                              ? ` · ${assignment.confirmedHours} ${countNoun(assignment.confirmedHours, 'hour')} confirmed`
                              : ' · hours not confirmed'}
                          </Text>
                        </View>
                        <CommunityStatusBadge
                          state={describeVolunteerAssignment(assignment.status)}
                          size="small"
                        />
                      </View>
                    </Card>
                  </View>
                ))}
              </Gutter>
            </Section>
          ) : null}
        </>
      ) : null}

      {/* ── Impact ────────────────────────────────────────────────────────── */}
      {tab === 'impact' ? (
        summary ? (
          <>
            <Gutter className="mt-4">
              <View className="flex-row" style={{ gap: 10 }}>
                <Stat
                  label="Hours confirmed"
                  value={summary.confirmedHours}
                  icon="time-outline"
                />
                <Stat
                  label="Completed"
                  value={summary.completedOpportunities}
                  icon="checkmark-done-outline"
                />
                <Stat
                  label="Organisations"
                  value={summary.organizationsSupported}
                  icon="business-outline"
                />
              </View>

              <View className="mt-4">
                <InlineRefusal
                  icon="information-circle-outline"
                  reason="Only hours an organiser has confirmed are counted. Diaspora does not add up hours you have told it about yourself — a number nobody stands behind is not worth showing."
                />
              </View>
            </Gutter>

            {summary.skills.length > 0 ? (
              <Section title="Skills you have used">
                <Gutter className="flex-row flex-wrap">
                  {summary.skills.map((skill) => (
                    <View
                      key={skill}
                      className="rounded-full px-3 py-1.5 mr-2 mb-2 bg-surface-muted"
                    >
                      {/* A skill is a label: neutral, on the muted surface that follows the scheme.
                          It was teal (money's colour, OD-3) on a fixed light grey. */}
                      <Text
                        style={{ color: tokens.color.text.secondary }}
                        className="text-[11px] font-bold"
                      >
                        {skill}
                      </Text>
                    </View>
                  ))}
                </Gutter>
              </Section>
            ) : null}

            {summary.certificates.length > 0 ? (
              <Section title="Certificates">
                <Gutter>
                  {summary.certificates.map((certificate) => (
                    <View key={certificate.certificateId} className="mb-2.5">
                      <Card>
                        <View className="flex-row items-center">
                          <View
                            style={{ backgroundColor: tokens.color.neutral[100] }}
                            className="w-10 h-10 rounded-xl items-center justify-center"
                          >
                            <Icon name="ribbon-outline" size="xs" tone="primary" />
                          </View>
                          <View className="flex-1 ml-3">
                            <Text
                              style={{ color: tokens.color.text.primary }}
                              className="text-xs font-bold tracking-tight"
                              numberOfLines={2}
                            >
                              {certificate.title}
                            </Text>
                            <Text
                              style={{ color: tokens.color.text.placeholder }}
                              className="text-[11px] font-bold mt-0.5"
                            >
                              {certificate.organizationName} · {certificate.hours} {countNoun(certificate.hours, 'hour')} ·{' '}
                              {readableDate(certificate.issuedAt)}
                            </Text>
                          </View>
                        </View>
                        {!certificate.downloadUrl ? (
                          <View className="mt-2.5">
                            <SimulatedFigure label="Not downloadable yet" />
                          </View>
                        ) : null}
                      </Card>
                    </View>
                  ))}
                </Gutter>
              </Section>
            ) : null}
          </>
        ) : (
          <Gutter className="mt-4">
            <EmptyState
              icon="sparkles-outline"
              title="Nothing to show yet"
              body="Complete a shift and your hours will appear here once the organiser confirms them."
            />
          </Gutter>
        )
      ) : null}

      <Gutter className="mt-8">
        <PrimaryButton
          label="Find something to help with"
          icon="search-outline"
          onPress={() => router.push('/community-life/volunteer')}
        />
      </Gutter>
    </CommunityScreen>
  );
}
