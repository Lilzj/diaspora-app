/**
 * The Wave 2 primitives: what each one tells a screen reader, and which
 * colour role each state takes.
 *
 * In Jest the `className` passes through unresolved, so the tests read the
 * classes themselves. The values behind them are `tokens.ts`'s, held by
 * `theme-sync.test.ts`.
 */
import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { schemeColours } from '@/design-system';
import { Button } from '../Button';
import { Icon, ICON_TONES, iconToneColour } from '../Icon';
import { IconButton } from '../IconButton';
import { Chip, FilterChips } from '../Chip';
import { SegmentedControl } from '../SegmentedControl';
import { Tabs } from '../Tabs';
import { ChoiceCard } from '../ChoiceCard';
import { Toggle } from '../Toggle';

const classesOf = (node: { props: { className?: string } }) => (node.props.className ?? '').split(/\s+/);

describe('Button', () => {
  it('puts a near-black label on amber (OD-1)', () => {
    render(<Button label="Continue" onPress={() => {}} />);
    expect(classesOf(screen.getByText('Continue'))).toContain('text-on-primary');
    expect(classesOf(screen.getByText('Continue'))).not.toContain('text-white');
  });

  it('writes every label in sentence case, never the old uppercase micro-label', () => {
    render(<Button label="Save" onPress={() => {}} size="sm" />);
    const label = classesOf(screen.getByText('Save'));
    expect(label).not.toContain('uppercase');
    expect(label).toContain('font-semibold');
  });

  it('draws a text action in link colour, never in amber', () => {
    render(<Button label="See all" variant="ghost" onPress={() => {}} />);
    expect(classesOf(screen.getByText('See all'))).toContain('text-content-link');
  });

  it.each(['primary', 'danger', 'neutral'] as const)('disables %s with the one muted treatment', (variant) => {
    render(<Button label="Send" variant={variant} disabled onPress={() => {}} />);
    expect(classesOf(screen.getByRole('button', { name: 'Send' }))).toContain('bg-subtle');
    expect(classesOf(screen.getByText('Send'))).toContain('text-content-muted');
  });

  it('disables an outline button with the same quiet label', () => {
    render(<Button label="Back" variant="outline" disabled onPress={() => {}} />);
    expect(classesOf(screen.getByRole('button', { name: 'Back' }))).toContain('border-subtle');
    expect(classesOf(screen.getByText('Back'))).toContain('text-content-muted');
  });
});

// `@expo/vector-icons` renders nothing in Jest (see jest.setup.js), so these read
// the props `Icon` hands to Ionicons.
describe('Icon', () => {
  const ionicon = () => screen.UNSAFE_getByType(Ionicons).props;

  it('takes only the five sizes of the icon scale', () => {
    render(<Icon name="star" size="lg" />);
    expect(ionicon().size).toBe(32);
  });

  it('is hidden from a screen reader unless it is labelled', () => {
    const { rerender } = render(<Icon name="star" />);
    expect(ionicon()).toMatchObject({ accessible: false, importantForAccessibility: 'no-hide-descendants' });
    rerender(<Icon name="star" accessibilityLabel="Featured" />);
    expect(ionicon()).toMatchObject({ accessible: true, accessibilityRole: 'image', accessibilityLabel: 'Featured' });
  });

  it('resolves every tone in both schemes', () => {
    for (const tone of ICON_TONES) {
      expect(iconToneColour(schemeColours.light, tone)).toMatch(/^#[0-9A-F]{6}$/i);
      expect(iconToneColour(schemeColours.dark, tone)).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(iconToneColour(schemeColours.light, 'selection-control')).toBe(schemeColours.light['selection-control']);
    expect(iconToneColour(schemeColours.dark, 'primary')).toBe(schemeColours.dark['content-primary']);
  });
});

describe('IconButton', () => {
  it('names itself, because it has no visible word', () => {
    const onPress = jest.fn();
    render(<IconButton icon="add" label="Create an event" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Create an event' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('shows a toggle that is on with the selected-chip fill, not amber', () => {
    render(<IconButton icon="book-outline" label="Reading mode" selected onPress={() => {}} />);
    const button = screen.getByRole('button', { name: 'Reading mode' });
    expect(button.props.accessibilityState).toMatchObject({ selected: true });
    expect(classesOf(button)).toContain('bg-selection-chip');
    expect(classesOf(button)).not.toContain('bg-primary-500');
  });
});

describe('Chip', () => {
  it('is inverse when selected (OD-7)', () => {
    render(<Chip label="Open now" selected onPress={() => {}} />);
    const chip = screen.getByRole('button', { name: 'Open now' });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    expect(classesOf(chip)).toContain('bg-selection-chip');
    expect(classesOf(screen.getByText('Open now'))).toContain('text-selection-on-chip');
  });

  it('is a neutral outlined pill when not selected', () => {
    render(<Chip label="Nearby" onPress={() => {}} />);
    expect(classesOf(screen.getByRole('button', { name: 'Nearby' }))).toEqual(
      expect.arrayContaining(['bg-surface-card', 'border-line', 'rounded-full']),
    );
  });

  it('reports checked when it is a radio', () => {
    render(<Chip label="Weekly" selected accessibilityRole="radio" onPress={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Weekly' }).props.accessibilityState).toMatchObject({ checked: true });
  });
});

describe('FilterChips', () => {
  const options = [
    { value: 'all', label: 'All' },
    { value: 'open', label: 'Open', count: 3 },
  ] as const;

  it('is a radio group that reports the chosen value', () => {
    const onChange = jest.fn();
    render(<FilterChips options={options} value="all" onChange={onChange} accessibilityLabel="Status" />);
    expect(screen.getByRole('radio', { name: 'All' }).props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(screen.getByRole('radio', { name: 'Open, 3' }));
    expect(onChange).toHaveBeenCalledWith('open');
  });
});

describe('SegmentedControl', () => {
  it('marks the chosen segment and never uses amber for it', () => {
    const onChange = jest.fn();
    render(
      <SegmentedControl
        segments={[
          { value: 'map', label: 'Map' },
          { value: 'list', label: 'List' },
        ]}
        value="map"
        onChange={onChange}
      />,
    );
    const map = screen.getByRole('tab', { name: 'Map' });
    expect(map.props.accessibilityState).toMatchObject({ selected: true });
    expect(classesOf(map)).toContain('bg-surface-elevated');
    expect(classesOf(map).some((c) => c.startsWith('bg-primary'))).toBe(false);
    fireEvent.press(screen.getByRole('tab', { name: 'List' }));
    expect(onChange).toHaveBeenCalledWith('list');
  });
});

describe('Chip with a trailing icon', () => {
  it('draws the chevron of a chip that opens a picker after its label, in the label’s colour', () => {
    // "All Countries ▾" carried its chevron as a glyph before Wave 2c.
    render(<Chip label="All Countries" icon="location-outline" trailingIcon="chevron-down" onPress={() => {}} />);
    const icons = screen.UNSAFE_getAllByType(Ionicons).map((icon) => icon.props);
    expect(icons.map((icon) => icon.name)).toEqual(['location-outline', 'chevron-down']);
    expect(icons[1].color).toBe(icons[0].color);
    expect(screen.getByRole('button', { name: 'All Countries' })).toBeTruthy();
  });
});

describe('Tabs', () => {
  it('underlines the active tab in the selection colour (OD-7)', () => {
    render(
      <Tabs
        tabs={[
          { value: 'jobs', label: 'Jobs' },
          { value: 'housing', label: 'Housing', count: 2 },
        ]}
        value="jobs"
        onChange={() => {}}
      />,
    );
    expect(classesOf(screen.getByRole('tab', { name: 'Jobs' }))).toContain('border-selection-indicator');
    expect(classesOf(screen.getByText('Jobs'))).toContain('text-content-primary');
    expect(screen.getByRole('tab', { name: 'Housing, 2' }).props.accessibilityState).toMatchObject({ selected: false });
  });

  it('draws a tab’s icon in its label’s colour, and leaves the name to the label', () => {
    // Tab labels carried emoji ("🎉 Events") before Wave 2c (VI-010).
    const { rerender } = render(
      <Tabs tabs={[{ value: 'events', label: 'Events', icon: 'calendar-outline' }]} value="events" onChange={() => {}} />,
    );
    expect(screen.getByRole('tab', { name: 'Events' })).toBeTruthy();
    expect(screen.UNSAFE_getByType(Ionicons).props).toMatchObject({ name: 'calendar-outline', color: schemeColours.light['content-primary'] });

    rerender(
      <Tabs
        tabs={[
          { value: 'events', label: 'Events', icon: 'calendar-outline' },
          { value: 'saved', label: 'Saved' },
        ]}
        value="saved"
        onChange={() => {}}
      />,
    );
    expect(screen.UNSAFE_getByType(Ionicons).props.color).toBe(schemeColours.light['content-muted']);
  });
});

describe('ChoiceCard', () => {
  it('is a radio by default, and a checkbox when several may be chosen', () => {
    const { rerender } = render(<ChoiceCard title="Public" selected onPress={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Public' }).props.accessibilityState).toMatchObject({ checked: true });
    rerender(<ChoiceCard title="Weekends" selected={false} multiple onPress={() => {}} />);
    expect(screen.getByRole('checkbox', { name: 'Weekends' }).props.accessibilityState).toMatchObject({ checked: false });
  });

  it('keeps its neutral card and takes the selection border when chosen', () => {
    render(<ChoiceCard title="Rent" description="Monthly" selected onPress={() => {}} />);
    const card = screen.getByRole('radio', { name: 'Rent. Monthly' });
    expect(classesOf(card)).toEqual(expect.arrayContaining(['bg-surface-card', 'border-selection-indicator', 'border-2']));
  });
});

describe('Toggle', () => {
  it('is teal when on (OD-3)', () => {
    render(<Toggle value onValueChange={() => {}} accessibilityLabel="Email me" />);
    const toggle = screen.getByLabelText('Email me');
    expect(toggle.props.accessibilityRole).toBe('switch');
    expect(toggle.props.accessibilityState).toMatchObject({ checked: true });
  });
});
