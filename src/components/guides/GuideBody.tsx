// ─────────────────────────────────────────────────────────────────────────────
// Diaspora Platform — Rendering a guide's structure (Remediation Wave D-3)
//
// `GuideResponse.sections[].blocks[]` is the platform's document model. The
// reader screen used to render `guide.content` — a single fixture string — with
// no structure at all, which is why its table of contents scrolled to
// `order * 250` pixels and hoped.
//
// ── The kind decides what the fields mean ───────────────────────────────────
//
// From `GuideBlockResponse`'s own documentation: text kinds carry prose in
// `content`; `Image`, `Video` and `Attachment` carry a **Media reference** in
// `mediaId` and use `content` as a caption; `Table` and `Links` carry an opaque
// JSON payload in `metadata` that the editor owns and the server never parses.
//
// So a renderer that printed `content` for every kind would print a caption
// where a picture belongs and nothing at all for a table. Each kind is handled,
// and the two the client cannot yet render — `Table` and `Links` with a payload
// this client did not write — say so rather than rendering an empty box. So do
// `Video` and `Attachment`, which were handed to the image tag.
//
// ── Why `metadata` is not parsed ────────────────────────────────────────────
//
// It is "opaque JSON for table and link payloads. **The editor owns the
// shape.**" This client's editor (`lib/guide-composer.ts`) does not write one,
// so any `metadata` present came from a different editor and guessing at its
// shape would be inventing a contract. The block renders its `content`, which is
// the human-readable form every producer does write.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';
import { View, Text } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { PagePhoto } from '@/components/PagePhoto';
import type { GuideBlockResponse, GuideSectionResponse } from '@/types/guides';
import { Card } from '@/components/Card';

interface GuideBodyProps {
  sections: GuideSectionResponse[];
  /** Tailwind class for body prose, so the reader's font-size control still works. */
  textClassName?: string;
  /** Tailwind class for section headings. */
  headingClassName?: string;
}

export function GuideBody({
  sections,
  textClassName = 'text-base text-content-strong',
  headingClassName = 'text-content-primary',
}: GuideBodyProps) {
  if (sections.length === 0) {
    return (
      <Text className="text-sm text-content-muted italic">
        This guide has no content yet.
      </Text>
    );
  }

  return (
    <View>
      {[...sections]
        .sort((a, b) => a.order - b.order)
        .map((section) => (
          <View key={section.sectionId} className="mb-6" testID={`guide-section-${section.sectionId}`}>
            <Text className={`text-lg font-bold mb-3 leading-snug ${headingClassName}`}>
              {section.title}
            </Text>
            {[...section.blocks]
              .sort((a, b) => a.order - b.order)
              .map((block) => (
                <GuideBlock key={block.blockId} block={block} textClassName={textClassName} />
              ))}
          </View>
        ))}
    </View>
  );
}

function GuideBlock({
  block,
  textClassName,
}: {
  block: GuideBlockResponse;
  textClassName: string;
}) {
  switch (block.kind) {
    case 'Tip':
      return (
        <Callout
          tone="success"
          icon="bulb-outline"
          label="Tip"
          text={block.content}
          textClassName={textClassName}
        />
      );

    case 'Warning':
      return (
        <Callout
          tone="error"
          icon="warning-outline"
          label="Important"
          text={block.content}
          textClassName={textClassName}
        />
      );

    case 'Callout':
      return (
        <Callout
          tone="info"
          icon="information-circle-outline"
          label="Note"
          text={block.content}
          textClassName={textClassName}
        />
      );

    // `content` is the **caption** on a media kind, not the body.
    case 'Image':
      return (
        <Captioned caption={block.content}>
          {block.mediaId ? (
            <PagePhoto photo={block.mediaId} style={{ width: '100%', height: 200, borderRadius: 12 }} />
          ) : (
            <NothingToDraw icon="image-outline" words="No image attached" />
          )}
        </Captioned>
      );

    case 'Video':
      return (
        <Captioned caption={block.content}>
          <NothingToDraw icon="videocam-outline" words="This video cannot be played in the app" />
        </Captioned>
      );

    case 'Attachment':
      return (
        <Captioned caption={block.content}>
          <NothingToDraw icon="document-outline" words="This file cannot be opened in the app" />
        </Captioned>
      );

    case 'Table':
    case 'Links':
      // The payload is `metadata`, and its shape belongs to whichever editor
      // wrote it. Rendering `content` is the honest subset.
      return block.content ? (
        <Card variant="inset" padding="sm" className="my-2">
          <Text className={`leading-relaxed ${textClassName}`}>{block.content}</Text>
        </Card>
      ) : null;

    case 'CodeSnippet':
      return block.content ? (
        <Card variant="inset" padding="sm" className="my-2">
          <Text className="text-xs font-mono text-content-strong">{block.content}</Text>
        </Card>
      ) : null;

    default:
      // `Markdown` and `RichText`. This client renders the text as written
      // rather than parsing it: a half-implemented markdown renderer shows
      // literal asterisks, which is worse than plain prose.
      return block.content ? (
        <Text className={`leading-relaxed mb-3 ${textClassName}`}>{block.content}</Text>
      ) : null;
  }
}

function Callout({
  tone,
  icon,
  label,
  text,
  textClassName,
}: {
  tone: 'success' | 'error' | 'info';
  /** Drawn before the label in the label's colour; the label still says what the callout is. */
  icon: IconName;
  label: string;
  text: string | null;
  textClassName: string;
}) {
  if (!text) return null;

  const border =
    tone === 'success'
      ? 'border-success-default'
      : tone === 'error'
        ? 'border-error-default'
        : 'border-info-default';

  const labelColor =
    tone === 'success'
      ? 'text-success-default'
      : tone === 'error'
        ? 'text-error-default'
        : 'text-info-default';

  return (
    <View className={`bg-surface-background border-l-4 ${border} p-3 rounded-r-xl my-2`}>
      <View className="flex-row items-center gap-1 mb-1">
        <Icon name={icon} size="xs" tone={tone} />
        <Text className={`text-[11px] font-bold uppercase tracking-wider ${labelColor}`}>{label}</Text>
      </View>
      <Text className={`leading-relaxed ${textClassName}`}>{text}</Text>
    </View>
  );
}

/** A media block: what it shows, and the author's words about it below. */
function Captioned({ caption, children }: { caption: string | null; children: React.ReactNode }) {
  return (
    <View className="my-3">
      {children}
      {caption ? <Text className="text-[11px] text-content-muted mt-1.5 italic">{caption}</Text> : null}
    </View>
  );
}

/**
 * The place of a media block that holds no picture, and why. The icon is faint,
 * as in `ReaderPhoto`: its colour follows the phone's scheme, and a primary one
 * could not be seen in a reading theme that is not the phone's.
 */
function NothingToDraw({ icon, words }: { icon: IconName; words: string }) {
  return (
    <Card variant="inset" padding="none" className="w-full h-[120px] items-center justify-center">
      <Icon name={icon} size="md" tone="faint" />
      <Text className="text-[11px] text-content-muted mt-1 font-semibold">{words}</Text>
    </Card>
  );
}
