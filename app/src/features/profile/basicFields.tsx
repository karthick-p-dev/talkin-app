import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { COUNTRIES, countryName } from './countries';
import { flagOf } from './flag';
import { PickerSheet, PickItem } from './PickerSheet';

export interface BasicValues {
  gender: string;
  birthYear: string;
  country: string;
}

export interface Locks {
  gender?: boolean;
  birthYear?: boolean;
  country?: boolean;
}

interface Options {
  username?: string | null;
  values: BasicValues;
  onChange: (next: Partial<BasicValues>) => void;
  locks?: Locks;
  hints?: boolean;
  detectedCountry?: string | null;
  detectedRegion?: string | null;
}

// 'none' means the person chose "Prefer not to say": nothing is sent to the server.
const GENDERS: PickItem[] = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
  { key: 'none', label: 'Prefer not to say' },
];
const genderLabel = (g: string) => GENDERS.find((x) => x.key === g)?.label ?? '';

export const genderToSend = (g: string) => (g === 'male' || g === 'female' || g === 'other' ? g : undefined);
export const yearToSend = (y: string) => (y ? Number(y) : undefined);

export function birthYears(now = new Date().getFullYear()): PickItem[] {
  const out: PickItem[] = [];
  for (let y = now - 13; y >= now - 100; y--) out.push({ key: String(y), label: String(y) });
  return out;
}

const COUNTRY_ITEMS: PickItem[] = COUNTRIES.map((c) => ({ key: c.code, label: c.name, prefix: flagOf(c.code) }));

type Which = 'gender' | 'birthYear' | 'country';

export function useBasicFields({ username, values, onChange, locks = {}, hints, detectedCountry, detectedRegion }: Options) {
  const { colors, spacing } = useTheme();
  const [open, setOpen] = useState<Which | null>(null);

  const row = (which: Which, label: string, value: string, prefix?: string) => {
    const locked = !!locks[which];
    const note = locked ? 'Already changed' : hints && value ? 'You can change this once' : null;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: locked }}
        disabled={locked}
        onPress={() => setOpen(which)}
        style={[styles.row, { padding: spacing.lg }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 17 }}>{label}</Text>
          {note ? <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>{note}</Text> : null}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 15 }}>{value ? `${prefix ? `${prefix} ` : ''}${value}` : 'Select'}</Text>
        {locked ? null : <Icon name="chevron-forward" size={14} color={colors.textMuted} />}
      </Pressable>
    );
  };

  const detected = [detectedRegion, countryName(detectedCountry)].filter(Boolean).join(', ');

  const group: ReactNode = (
    <View style={{ gap: spacing.sm }}>
      <Group>
        {username ? (
          <View style={[styles.row, { padding: spacing.lg }]}>
            <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>Username</Text>
            <Text style={{ color: colors.textMuted, fontSize: 15 }}>@{username}</Text>
          </View>
        ) : null}
        {row('gender', 'Gender', genderLabel(values.gender))}
        {row('birthYear', 'Birth year', values.birthYear)}
        {row('country', 'Country', values.country ? countryName(values.country) : '', flagOf(values.country))}
      </Group>
      {detected ? <Text style={{ color: colors.textMuted, fontSize: 12, marginLeft: spacing.sm }}>Detected: {detected}</Text> : null}
    </View>
  );

  const close = () => setOpen(null);
  const pick = (which: Which) => (key: string) => {
    onChange({ [which]: key });
    close();
  };
  const sheet: ReactNode =
    open === 'gender' ? (
      <PickerSheet title="Gender" items={GENDERS} selected={values.gender} onPick={pick('gender')} onClose={close} />
    ) : open === 'birthYear' ? (
      <PickerSheet title="Birth year" items={birthYears()} selected={values.birthYear} onPick={pick('birthYear')} onClose={close} />
    ) : open === 'country' ? (
      <PickerSheet title="Country" items={COUNTRY_ITEMS} selected={values.country} searchable onPick={pick('country')} onClose={close} />
    ) : null;

  return { group, sheet };
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12 } });
