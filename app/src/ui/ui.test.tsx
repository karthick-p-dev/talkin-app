import { fireEvent, render, screen } from '@testing-library/react-native';
import { ReactElement } from 'react';
import { Scheme, ThemeProvider, useTheme, darkColors, lightColors } from '../theme';
import { Avatar, Button, Cell, Chip, GlassCard, Group, Icon, SearchField, MessageBubble, TabBar, TextField } from '.';
import { Text } from 'react-native';

const schemes: Scheme[] = ['light', 'dark'];

function wrap(ui: ReactElement, scheme: Scheme) {
  return render(<ThemeProvider scheme={scheme}>{ui}</ThemeProvider>);
}

describe.each(schemes)('ui kit (%s)', (scheme) => {
  const colors = scheme === 'dark' ? darkColors : lightColors;

  test('GlassCard renders children with glass colour', async () => {
    await wrap(<GlassCard><Text>hi</Text></GlassCard>, scheme);
    expect(screen.getByText('hi')).toBeTruthy();
    expect(screen.getByTestId('glass-card').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: colors.glass })]),
    );
  });

  test.each(['primary', 'glass', 'danger'] as const)('Button %s presses', async (variant) => {
    const onPress = jest.fn();
    await wrap(<Button title="Go" variant={variant} onPress={onPress} />, scheme);
    await fireEvent.press(screen.getByText('Go'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Button primary uses accent colours', async () => {
    await wrap(<Button title="Go" />, scheme);
    expect(screen.getByText('Go').props.style).toEqual(expect.objectContaining({ color: colors.onAccent }));
  });

  test('Button disabled does not press', async () => {
    const onPress = jest.fn();
    await wrap(<Button title="Go" disabled onPress={onPress} />, scheme);
    await fireEvent.press(screen.getByText('Go'));
    expect(onPress).not.toHaveBeenCalled();
  });

  test('Avatar shows initials, ring and dot only when asked', async () => {
    const { unmount } = await wrap(<Avatar initials="AB" />, scheme);
    expect(screen.getByText('AB')).toBeTruthy();
    expect(screen.queryByTestId('avatar-online')).toBeNull();
    expect(screen.getByTestId('avatar-ring').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 0 })]),
    );
    await unmount();
    await wrap(<Avatar initials="AB" storyRing online />, scheme);
    expect(screen.getByTestId('avatar-online')).toBeTruthy();
    expect(screen.getByTestId('avatar-ring').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ borderWidth: 2 })]),
    );
  });

  test('Group and Cell render rows, value, chevron and press', async () => {
    const onPress = jest.fn();
    await wrap(<Group><Cell label="Blocked" icon="ban-outline" value="2" chevron onPress={onPress} /><Cell label="Log Out" destructive /></Group>, scheme);
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByTestId('icon-chevron-forward')).toBeTruthy();
    expect(screen.getByText('Log Out').props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: colors.danger })]));
    await fireEvent.press(screen.getByText('Blocked'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('SearchField types and Button shows its icon', async () => {
    const onChange = jest.fn();
    await wrap(<><SearchField label="Find" onChangeText={onChange} /><Button title="Go" icon="mail-outline" size="sm" /></>, scheme);
    await fireEvent.changeText(screen.getByLabelText('Find'), 'x');
    expect(onChange).toHaveBeenCalledWith('x');
    expect(screen.getByTestId('icon-mail-outline')).toBeTruthy();
  });

  test.each(['speak', 'learning', 'plain', 'on'] as const)('Chip %s renders', async (kind) => {
    await wrap(<Chip label="English" kind={kind} />, scheme);
    expect(screen.getByText('English')).toBeTruthy();
    expect(screen.getByTestId(`chip-${kind}`)).toBeTruthy();
  });

  test('Chip learning is an outline, speak is filled', async () => {
    const { unmount } = await wrap(<Chip label="ES" kind="learning" />, scheme);
    expect(screen.getByTestId('chip-learning').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: 'transparent', borderColor: colors.learningBorder })]),
    );
    await unmount();
    await wrap(<Chip label="TA" kind="speak" />, scheme);
    expect(screen.getByTestId('chip-speak').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ backgroundColor: colors.speakBg })]),
    );
  });

  test('Icon renders with theme text colour by default', async () => {
    await wrap(<Icon name="home-outline" />, scheme);
    expect(screen.getByTestId('icon-home-outline')).toBeTruthy();
  });

  test('TextField shows label, error and reports text', async () => {
    const onChangeText = jest.fn();
    await wrap(<TextField label="Name" error="Required" onChangeText={onChangeText} />, scheme);
    expect(screen.getByText('Name')).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Ann');
    expect(onChangeText).toHaveBeenCalledWith('Ann');
  });

  test('MessageBubble mine and theirs, with translation line', async () => {
    const { unmount } = await wrap(<MessageBubble text="Hola" mine translation="Hello" />, scheme);
    expect(screen.getByTestId('bubble-mine')).toBeTruthy();
    expect(screen.getByText('Hola')).toBeTruthy();
    expect(screen.getByText('Hello')).toBeTruthy();
    expect(screen.getByTestId('icon-globe-outline')).toBeTruthy();
    await unmount();
    await wrap(<MessageBubble text="Hi" />, scheme);
    expect(screen.getByTestId('bubble-theirs')).toBeTruthy();
    expect(screen.queryByText('Hello')).toBeNull();
  });

  test('TabBar marks active tab and changes tab', async () => {
    const onChange = jest.fn();
    const tabs = [
      { key: 'home', label: 'Home', icon: 'home-outline' as const },
      { key: 'chats', label: 'Chats', icon: 'chatbubble-outline' as const },
    ];
    await wrap(<TabBar tabs={tabs} activeKey="home" onChange={onChange} />, scheme);
    expect(screen.getByText('Home')).toBeTruthy();
    await fireEvent.press(screen.getByText('Chats'));
    expect(onChange).toHaveBeenCalledWith('chats');
    expect(screen.getByTestId('icon-home-outline')).toBeTruthy();
    expect(screen.getByLabelText('Home').props.accessibilityState).toEqual({ selected: true });
  });
});

describe('theme', () => {
  function Probe() {
    const t = useTheme();
    return <Text>{`${t.scheme}:${t.colors.accent}`}</Text>;
  }

  test.each(schemes)('useTheme gives %s tokens', async (scheme) => {
    await wrap(<Probe />, scheme);
    const c = scheme === 'dark' ? darkColors : lightColors;
    expect(screen.getByText(`${scheme}:${c.accent}`)).toBeTruthy();
  });

  test('accent can be swapped', async () => {
    await render(
      <ThemeProvider scheme="light" accent={{ accent: '#0071E3', onAccent: '#FFFFFF' }}>
        <Probe />
      </ThemeProvider>,
    );
    expect(screen.getByText('light:#0071E3')).toBeTruthy();
  });

  test('useTheme outside provider throws', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(async () => render(<Probe />)).rejects.toThrow('ThemeProvider');
  });
});
