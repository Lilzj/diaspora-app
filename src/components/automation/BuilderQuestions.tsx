import React from 'react';
import { Text, View } from 'react-native';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { useTheme } from '@/design-system';
import { applyTemplateField, readFieldValue } from '@/lib/automation/templates';
import type { AutomationDraft, AutomationTemplateField } from '@/types/automation';
import { CountryValueEditor } from './BuilderControls';

export interface BuilderQuestionsProps {
  /** From `questionsFor`. */
  questions: AutomationTemplateField[];
  draft: AutomationDraft;
  onChange: (draft: AutomationDraft) => void;
}

/** What the builder has to ask: the two or three decisions that are genuinely the member's. */
export function BuilderQuestions({ questions, draft, onChange }: BuilderQuestionsProps) {
  const { tokens } = useTheme();

  if (questions.length === 0) return null;

  return (
    <View className="mt-3">
      {questions.map((field, index) => {
        const currentValue = readFieldValue(draft, field);

        return (
          <View key={`${field.target}-${field.targetId ?? field.key}-${index}`} className="mb-4">
            <Text
              style={{ color: tokens.color.text.primary }}
              className="text-[13px] font-bold mb-1"
            >
              {field.label}
            </Text>
            {field.helpText ? (
              <Text
                style={{ color: tokens.color.text.secondary }}
                className="text-[11px] font-medium mb-2 leading-relaxed"
              >
                {field.helpText}
              </Text>
            ) : null}

            {field.choices ? (
              <View className="flex-row flex-wrap">
                {field.choices.map((choice) => (
                  <Chip
                    key={choice.value}
                    label={choice.label}
                    size="sm"
                    accessibilityRole="radio"
                    selected={String(currentValue ?? '') === choice.value}
                    onPress={() => onChange(applyTemplateField(draft, field, choice.value))}
                    className="mr-1.5 mb-1.5"
                  />
                ))}
              </View>
            ) : field.valueKind === 'country' ? (
              // The code the platform compares, chosen by name — see
              // `CountryValueEditor`. A text box here asked for "Mauritius" and
              // the platform compares `MU`.
              <CountryValueEditor
                value={(currentValue ?? null) as AutomationDraft['conditions'][number]['value']}
                isList={false}
                onChange={(next) => onChange(applyTemplateField(draft, field, next))}
              />
            ) : (
              <Input
                accessibilityLabel={field.label}
                value={currentValue === null || currentValue === undefined ? '' : String(currentValue)}
                onChangeText={(text) =>
                  onChange(
                    applyTemplateField(
                      draft,
                      field,
                      field.valueKind === 'money' || field.valueKind === 'number'
                        ? text === ''
                          ? null
                          : Number(text)
                        : text
                    )
                  )
                }
                keyboardType={field.valueKind === 'money' || field.valueKind === 'number' ? 'numeric' : 'default'}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}
