import React from 'react';
import { Text, View } from 'react-native';
import { ListGroup, ListRow } from '@/components/ListRow';
import type { DataGroup } from '@/lib/privacy/data-summary';

/**
 * Sets of a member's data under one heading, a card for each part of Diaspora that holds some.
 *
 * Shared by the download and the deletion screens. Each set shows the server's own sentence about
 * it, where there is one. Draws nothing at all when there is nothing to list.
 */
export function DataGroups({ title, note, groups }: { title: string; note?: string; groups: DataGroup[] }) {
  if (groups.length === 0) return null;

  return (
    <View className="mb-6">
      <Text accessibilityRole="header" className="text-lg font-semibold text-content-primary px-1">
        {title}
      </Text>
      {note ? <Text className="text-content-muted text-sm leading-5 px-1 mt-1">{note}</Text> : null}

      {groups.map((group) => (
        <ListGroup key={group.title} title={group.title} className="mt-4">
          {group.lines.map((line) => (
            <ListRow
              key={line.key}
              title={line.name}
              subtitle={line.reason}
              value={line.count?.toLocaleString()}
              accessible
              accessibilityLabel={[line.name, line.count?.toLocaleString(), line.reason].filter(Boolean).join('. ')}
            />
          ))}
        </ListGroup>
      ))}
    </View>
  );
}
