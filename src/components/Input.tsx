/**
 * Every text field in the app is drawn here — visual audit, Wave 2e.
 *
 * The audit found 171 raw `TextInput`s in 97 files beside 108 uses of this
 * component in 22, drawn four ways: a pill with an icon and a border, a pill
 * with neither, a 20 px filled box and a borderless filled box (VI-024). Only
 * this component drew a focus state, and that was a 1 px amber edge at 1.98:1
 * (VI-082). The sign-in fields drew none (VI-007), and nothing drew a disabled
 * field.
 *
 * What is decided here, once:
 *
 * - **Shape.** A single-line field is a pill (OD-4). A multiline field keeps
 *   the pill's corner, half the single-line height, so one line of it is the
 *   pill and more lines stretch it.
 * - **Focus is a 2 px ink edge** (`focus`: near-black, near-white in dark),
 *   11:1 against the resting edge. The padding gives up the extra pixel, so the
 *   text does not move. The caret and the selection are ink too, not the
 *   system's teal, which is reserved for money and selection controls (OD-3).
 * - **Error** turns the edge red and, given a message, says it below the
 *   field as it appears. **Disabled** (`editable={false}`) is a muted fill with
 *   muted text. **Placeholders** are `content-muted`, 4.59:1 on the field.
 * - **Text** is 16 px at regular weight: the member's own words, not interface.
 * - **Sizes.** `md`, 56 px, for forms. `sm`, 48 px, the height of a default
 *   `Button`, for a field in a row with one, in a sheet or in a header.
 *
 * Variants: `search` (a muted pill with the search icon, a clear button and
 * the search return key; `sm` unless told otherwise), `amount` (a 64 px pill
 * with a large tabular figure), and `multiline` with `rows` and `maxRows`.
 * `leadingIcon`, `leading` and `trailing` put an icon, a currency or a button
 * inside the field. `onPress` turns the field into a control that opens
 * something else instead of taking typing.
 *
 * `className` places the field (margins, flex, width); the field draws itself,
 * so it takes no `style` and no colours. `inputs.test.ts` holds this file as
 * the only place a `TextInput` is drawn.
 */
import React from 'react';
import { Platform, Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { tv } from 'tailwind-variants';
import { fontWeight, useSchemeColours } from '@/design-system';
import { Icon, type IconName } from './Icon';

export type InputSize = 'sm' | 'md';
export type InputVariant = 'default' | 'search' | 'amount';
/** What a ref to the field holds: the text field inside, so `focus()` and `blur()` work as before. */
export type InputRef = React.ComponentRef<typeof TextInput>;

/**
 * Outer heights in px, edges included. `md` is this component's old `h-14` and a large `Button`; `sm` is the
 * search bar's old `h-12` and a default `Button`, and the 48 dp touch target. Spacing classes are px tokens.
 */
const HEIGHT = { sm: 48, md: 56, amount: 64 } as const;
const PADDING_X = 16;
/** `text-base`: 16 px on a 24 px line. */
const FONT_SIZE = 16;
const LINE = 24;
/** A money figure: a display numeral, the one place weight goes past bold. */
const AMOUNT_TEXT = { fontSize: 28, lineHeight: 34, fontWeight: fontWeight.extrabold, fontVariant: ['tabular-nums'] } as const;
const DEFAULT_ROWS = 3;

const container = tv({ base: 'w-full' });

export interface InputProps
  extends Omit<
    TextInputProps,
    | 'style'
    | 'placeholderTextColor'
    | 'cursorColor'
    | 'selectionColor'
    | 'selectionHandleColor'
    | 'underlineColorAndroid'
    | 'textAlignVertical'
    | 'numberOfLines'
  > {
  /** Shown above the field, and read as its name unless `accessibilityLabel` says otherwise. */
  label?: string;
  /** A message turns the edge red and is said below the field; `true` turns the edge red alone. */
  error?: string | boolean;
  /** Where the field sits: margins, flex, width. Never colour, shape or height. */
  className?: string;
  size?: InputSize;
  variant?: InputVariant;
  /** An icon inside the field, before the text. A search field has one already. */
  leadingIcon?: IconName;
  /** Anything else before the text: a currency, a country code. */
  leading?: React.ReactNode;
  /** After the text: a show-password button, a unit. A search field draws its own clear button. */
  trailing?: React.ReactNode;
  /** Lines a multiline field shows while empty. It grows from there. */
  rows?: number;
  /** Lines a multiline field grows to before it scrolls. Unbounded if not given. */
  maxRows?: number;
  /** Pressing the field calls this instead of opening the keyboard: a field that opens a picker or a search screen. */
  onPress?: () => void;
  /** A search field draws a clear button, "Clear search", while it holds text; `false` leaves clearing to the screen. */
  clearable?: boolean;
  ref?: React.Ref<InputRef>;
}

export function Input({
  label,
  error,
  className,
  size,
  variant = 'default',
  leadingIcon,
  leading,
  trailing,
  rows,
  maxRows,
  onPress,
  clearable = true,
  ref,
  multiline,
  editable,
  onFocus,
  onBlur,
  accessibilityLabel,
  accessibilityHint,
  returnKeyType,
  ...rest
}: InputProps) {
  const colours = useSchemeColours();
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<InputRef | null>(null);
  const setInputRef = React.useCallback(
    (node: InputRef | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  const isSearch = variant === 'search';
  const isAmount = variant === 'amount';
  const isMultiline = Boolean(multiline) && !isAmount;
  const fieldSize: InputSize = size ?? (isSearch ? 'sm' : 'md');
  const height = isAmount ? HEIGHT.amount : HEIGHT[fieldSize];
  const isControl = Boolean(onPress);
  const disabled = editable === false && !isControl;
  const message = typeof error === 'string' && error.trim() ? error.trim() : undefined;
  const hasError = Boolean(error);
  const isFocused = focused && !disabled && !isControl;

  // The edge thickens on focus and the padding gives the pixel back, so
  // neither the field's size nor its text moves.
  const edge = isFocused ? 2 : 1;
  // At rest an empty field has only its edge to show it is there, so the edge is
  // `edge`, 3:1 or more on every surface (WCAG 1.4.11); a search field's too. It was
  // `line`, 1.5:1. A disabled field keeps the faint edge, as an inactive part may.
  const edgeColour = hasError
    ? colours.error
    : isFocused
      ? colours.focus
      : disabled
        ? colours.subtle
        : colours.edge;
  const fill = disabled || isSearch ? colours['surface-muted'] : colours['surface-background'];
  const textColour = disabled ? colours['content-muted'] : colours['content-primary'];
  const ink = colours['content-primary'];

  // A single line sits centred; a multiline field puts its first line where
  // the single-line field's would be.
  const padY = (height - 2 - (isAmount ? AMOUNT_TEXT.lineHeight : LINE)) / 2;
  const boxStyle = isMultiline
    ? {
        minHeight: (rows ?? DEFAULT_ROWS) * LINE + 2 * padY + 2,
        maxHeight: maxRows ? maxRows * LINE + 2 * padY + 2 : undefined,
        borderRadius: height / 2,
        paddingVertical: padY + 1 - edge,
      }
    : { height, borderRadius: height / 2 };

  const showClear =
    isSearch && clearable && !isControl && !disabled && Boolean(rest.value) && Boolean(rest.onChangeText);
  const iconName = leadingIcon ?? (isSearch ? 'search' : undefined);
  // The message, then the screen's own hint. A message ending in its own full
  // stop is not given a second one, which a screen reader reads aloud.
  const hint =
    [message && (/[.!?]$/.test(message) ? message : `${message}.`), accessibilityHint].filter(Boolean).join(' ') ||
    undefined;

  return (
    <View className={container({ className })}>
      {label ? <Text className="mb-2 text-sm font-medium text-content-muted">{label}</Text> : null}
      <Pressable
        onPress={isControl ? onPress : () => inputRef.current?.focus()}
        disabled={disabled}
        // Only a control is its own element; otherwise the screen reader lands
        // on the text field inside, which carries the name and the state.
        accessible={isControl}
        accessibilityRole={isControl ? 'button' : undefined}
        accessibilityLabel={isControl ? (accessibilityLabel ?? label ?? rest.placeholder) : undefined}
        accessibilityHint={isControl ? hint : undefined}
        className="flex-row"
        style={{
          alignItems: isMultiline ? 'flex-start' : 'center',
          backgroundColor: fill,
          borderColor: edgeColour,
          borderWidth: edge,
          paddingHorizontal: PADDING_X + 1 - edge,
          ...boxStyle,
        }}
      >
        {iconName ? (
          <View style={{ marginRight: 8, marginTop: isMultiline ? (LINE - 20) / 2 : 0 }}>
            <Icon name={iconName} size="sm" tone="muted" />
          </View>
        ) : null}
        {leading ? <View style={{ marginRight: 8 }}>{leading}</View> : null}
        <TextInput
          {...rest}
          ref={setInputRef}
          multiline={isMultiline}
          editable={isControl ? false : editable}
          importantForAccessibility={isControl ? 'no-hide-descendants' : undefined}
          accessibilityElementsHidden={isControl || undefined}
          returnKeyType={returnKeyType ?? (isSearch ? 'search' : undefined)}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          // The label is a sibling `Text`, which a screen reader does not tie
          // to the field, so the field states its own name.
          accessibilityLabel={accessibilityLabel ?? label}
          // Announces the validation message when the field takes focus,
          // instead of leaving it as text the member has to go looking for.
          accessibilityHint={hint}
          accessibilityState={{ disabled }}
          placeholderTextColor={colours['content-muted']}
          cursorColor={ink}
          selectionHandleColor={ink}
          // Android paints the selection in this colour, so it is translucent
          // there; iOS draws its caret in it and tints the selection itself.
          selectionColor={Platform.OS === 'android' ? `${ink}40` : ink}
          underlineColorAndroid="transparent"
          textAlignVertical={isMultiline ? 'top' : 'center'}
          style={[
            // A control's field takes no touches, so a press lands on the control.
            { flex: 1, color: textColour, padding: 0, margin: 0, pointerEvents: isControl ? 'none' : 'auto' },
            isAmount
              ? AMOUNT_TEXT
              : isMultiline
                ? { fontSize: FONT_SIZE, lineHeight: LINE, maxHeight: maxRows ? maxRows * LINE : undefined }
                : { fontSize: FONT_SIZE, alignSelf: 'stretch' },
          ]}
        />
        {showClear ? (
          <Pressable
            onPress={() => rest.onChangeText?.('')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            style={{ marginLeft: 8 }}
          >
            <Icon name="close-circle" size="sm" tone="muted" />
          </Pressable>
        ) : null}
        {trailing ? <View style={{ marginLeft: 8 }}>{trailing}</View> : null}
      </Pressable>
      {message ? (
        <Text
          className="mt-1 text-sm text-error-default"
          // Errors appear after a submit attempt; without a live region the
          // member is told nothing and the form simply refuses to advance.
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
