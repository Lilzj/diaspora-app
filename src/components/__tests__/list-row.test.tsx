/**
 * What the one list row draws — visual audit, Wave 2j (VI-038).
 *
 * My Profile drew "open this section" in four colours, and every menu drew its
 * rows its own way. These pin what `ListRow` and `ListGroup` draw, when the
 * chevron shows, and how a screen reader meets a row.
 */
import React from 'react';
import { Switch, Text } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Icon } from '../Icon';
import { ListGroup, ListRow } from '../ListRow';

const classes = (className: unknown) => String(className).split(/\s+/);

describe('ListRow', () => {
  it('is one button that says its title, subtitle and value, and opens on a press', () => {
    const open = jest.fn();
    render(<ListRow icon="wallet-outline" title="Wallet" subtitle="Balance and payments" value="Rs0.00" onPress={open} />);
    const button = screen.getByRole('button', { name: 'Wallet. Balance and payments. Rs0.00' });

    fireEvent.press(button);
    expect(open).toHaveBeenCalledTimes(1);
    expect(classes(button.props.className)).toEqual(expect.arrayContaining(['flex-row', 'min-h-14', 'px-4', 'py-3']));
  });

  it('shows the faint chevron when it opens something, and only then', () => {
    const { rerender } = render(<ListRow title="Settings" onPress={jest.fn()} />);
    const chevron = () => screen.UNSAFE_queryAllByType(Icon).filter((i) => i.props.name === 'chevron-forward');

    expect(chevron()).toHaveLength(1);
    expect(chevron()[0].props.tone).toBe('faint');

    rerender(<ListRow title="Settings" onPress={jest.fn()} chevron={false} />);
    expect(chevron()).toHaveLength(0);

    rerender(<ListRow title="Version" value="1.0.1" />);
    expect(chevron()).toHaveLength(0);
  });

  it('draws its icon neutral in a muted tile: no row has an accent of its own', () => {
    render(<ListRow icon="trending-up-outline" title="Grow" onPress={jest.fn()} />);
    const icon = screen.UNSAFE_getAllByType(Icon).find((i) => i.props.name === 'trending-up-outline');

    expect(icon?.props.tone).toBe('secondary');
    expect(classes(screen.getByText('Grow').props.className)).toEqual(
      expect.arrayContaining(['text-base', 'font-semibold', 'text-content-primary']),
    );
  });

  it('turns its title and icon red when it deletes or leaves', () => {
    render(<ListRow icon="trash-outline" title="Delete account" variant="danger" onPress={jest.fn()} />);

    expect(classes(screen.getByText('Delete account').props.className)).toContain('text-error-default');
    expect(screen.UNSAFE_getAllByType(Icon).find((i) => i.props.name === 'trash-outline')?.props.tone).toBe('error');
  });

  it('keeps a switch in it reachable: a row without a press is not one element', () => {
    render(
      <ListRow title="Email notifications" subtitle="Everything except security mail" trailing={<Switch value accessibilityLabel="Email notifications" />} testID="row" />,
    );

    expect(screen.getByTestId('row').props.accessible).toBeFalsy();
    expect(screen.getByLabelText('Email notifications')).toBeTruthy();
  });

  it('draws a leading node in place of the icon', () => {
    render(<ListRow title="Nigerian Diaspora" leading={<Text>NG</Text>} onPress={jest.fn()} />);

    expect(screen.getByText('NG')).toBeTruthy();
  });

  it('does nothing when disabled, and says so', () => {
    const open = jest.fn();
    render(<ListRow title="Withdraw" onPress={open} disabled />);
    const button = screen.getByRole('button', { name: 'Withdraw' });

    fireEvent.press(button);
    expect(open).not.toHaveBeenCalled();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
  });

  it('places itself with className without losing its look', () => {
    render(<ListRow title="Saved" onPress={jest.fn()} className="mt-2" />);

    expect(classes(screen.getByRole('button', { name: 'Saved' }).props.className)).toEqual(
      expect.arrayContaining(['mt-2', 'min-h-14', 'px-4']),
    );
  });
});

describe('ListGroup', () => {
  it('puts its rows in one card, a hairline between each, under its eyebrow', () => {
    render(
      <ListGroup title="Money">
        <ListRow title="Wallet" onPress={jest.fn()} />
        <ListRow title="Grow" onPress={jest.fn()} />
        {false}
        <ListRow title="Analytics" onPress={jest.fn()} />
      </ListGroup>,
    );

    expect(screen.getByRole('header', { name: 'Money' })).toBeTruthy();
    // The host element around a row: the first one above the row's own Pressable.
    const wrapper = (name: string) => {
      let node = screen.getByRole('button', { name }).parent;
      while (node && typeof node.type !== 'string') node = node.parent;
      return node;
    };
    expect(classes(wrapper('Wallet')?.props.className)).not.toContain('border-t');
    expect(classes(wrapper('Grow')?.props.className)).toEqual(expect.arrayContaining(['border-t', 'border-subtle']));
    expect(classes(wrapper('Analytics')?.props.className)).toContain('border-t');
  });
});
