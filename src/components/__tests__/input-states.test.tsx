/**
 * The states `Input` draws for every field — visual audit, Wave 2e.
 *
 * Focus, error and disabled were drawn screen by screen, or not at all (VI-007,
 * VI-024), and the one shared focus edge was amber at 1.98:1 (VI-082). These
 * pin what the field now decides once. They read the edge the member sees, the
 * box around the text, rather than a class name.
 */
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { schemeColours } from '@/design-system/tokens';
import { Input } from '../Input';

const light = schemeColours.light;

/** The box around the text field: the nearest ancestor that draws an edge. */
function box(field: ReactTestInstance) {
  let node: ReactTestInstance | null = field.parent;
  while (node) {
    const style = StyleSheet.flatten(node.props.style);
    if (style && style.borderWidth !== undefined) return style;
    node = node.parent;
  }
  throw new Error('the field has no box with an edge');
}

describe('Input states', () => {
  it('takes the ink focus edge, 2 px, even when the screen listens to focus itself', () => {
    // The old field spread the caller's props after its own handlers, so a
    // screen that passed onFocus silently switched the focus state off.
    const onFocus = jest.fn();
    render(<Input accessibilityLabel="Name" value="" onChangeText={() => {}} onFocus={onFocus} />);
    const field = screen.getByLabelText('Name');

    expect(box(field)).toMatchObject({ borderWidth: 1, borderColor: light.line });
    fireEvent(field, 'focus');

    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(box(field)).toMatchObject({ borderWidth: 2, borderColor: light.focus });
  });

  it('gives the edge back on blur, and the padding keeps the text where it was', () => {
    const onBlur = jest.fn();
    render(<Input accessibilityLabel="Name" value="" onChangeText={() => {}} onBlur={onBlur} />);
    const field = screen.getByLabelText('Name');
    const resting = box(field);

    fireEvent(field, 'focus');
    const focused = box(field);
    fireEvent(field, 'blur');

    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(box(field)).toMatchObject({ borderWidth: 1, borderColor: light.line });
    // Edge plus padding is the same in both states.
    expect(Number(focused.borderWidth) + Number(focused.paddingHorizontal)).toBe(
      Number(resting.borderWidth) + Number(resting.paddingHorizontal),
    );
  });

  it('stays red with an error, focused or not, and says a message below', () => {
    render(<Input accessibilityLabel="Email" value="" onChangeText={() => {}} error="Enter a valid email" />);
    const field = screen.getByLabelText('Email');

    expect(box(field).borderColor).toBe(light.error);
    fireEvent(field, 'focus');
    expect(box(field)).toMatchObject({ borderWidth: 2, borderColor: light.error });
    expect(screen.getByText('Enter a valid email')).toBeTruthy();
  });

  it('says the message once, with one full stop, before the screen’s own hint', () => {
    render(
      <Input
        accessibilityLabel="Title"
        accessibilityHint="Shown on the event page"
        value=""
        onChangeText={() => {}}
        error="This one is needed."
      />,
    );

    expect(screen.getByLabelText('Title').props.accessibilityHint).toBe('This one is needed. Shown on the event page');
  });

  it('turns the edge red without a message when the screen says the error elsewhere', () => {
    render(<Input accessibilityLabel="Title" value="" onChangeText={() => {}} error />);

    expect(box(screen.getByLabelText('Title')).borderColor).toBe(light.error);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('draws a disabled field muted and tells a screen reader', () => {
    render(<Input accessibilityLabel="Country" value="Ghana" onChangeText={() => {}} editable={false} />);
    const field = screen.getByLabelText('Country');

    expect(box(field)).toMatchObject({ backgroundColor: light['surface-muted'], borderColor: light.subtle });
    expect(StyleSheet.flatten(field.props.style).color).toBe(light['content-muted']);
    expect(field.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('draws placeholders and the caret in the field’s own colours, not the system’s', () => {
    render(<Input accessibilityLabel="Name" placeholder="Your name" value="" onChangeText={() => {}} />);
    const field = screen.getByLabelText('Name');

    expect(field.props.placeholderTextColor).toBe(light['content-muted']);
    expect(field.props.cursorColor).toBe(light['content-primary']);
  });

  it('a search field clears itself through onChangeText', () => {
    const onChangeText = jest.fn();
    render(<Input variant="search" placeholder="Search members" value="Ama" onChangeText={onChangeText} />);

    fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));

    expect(onChangeText).toHaveBeenCalledWith('');
  });

  it('leaves clearing to the screen when told to', () => {
    render(<Input variant="search" clearable={false} value="Ama" onChangeText={() => {}} />);

    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('a field with onPress is a button that opens something, not a place to type', () => {
    const onPress = jest.fn();
    render(<Input accessibilityLabel="Start date" value="12 Dec" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Start date' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('sizes a multiline field by rows, its corner half the single-line height', () => {
    render(<Input accessibilityLabel="About" value="" onChangeText={() => {}} multiline rows={4} />);

    // 4 lines of 24 px, the single-line field's vertical padding (15 px each side), the two 1 px edges.
    expect(box(screen.getByLabelText('About'))).toMatchObject({ minHeight: 128, borderRadius: 28 });
  });
});
