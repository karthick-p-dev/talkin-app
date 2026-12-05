import { ReactNode, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useT } from '../../i18n';
import { useTheme } from '../../theme';
import { Group, Icon } from '../../ui';
import { COUNTRIES, countryName } from './countries';
import { regionName } from '../../i18n/region';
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
const genderItems = (t: (k: string) => string): PickItem[] => [
  { key: 'male', label: t('gender.male') },
  { key: 'female', label: t('gender.female') },
  { key: 'other', label: t('gender.other') },
  { key: 'none', label: t('gender.none') },
];

export const genderToSend = (g: string) => (g === 'male' || g === 'female' || g === 'other' ? g : undefined);
export const yearToSend = (y: string) => (y ? Number(y) : undefined);

export function birthYears(now = new Date().getFullYear()): PickItem[] {
  const out: PickItem[] = [];
  for (let y = now - 13; y >= now - 100; y--) out.push({ key: String(y), label: String(y) });
  return out;
}

const countryItems = (): PickItem[] => COUNTRIES.map((c) => ({ key: c.code, label: regionName(c.code, c.name), prefix: flagOf(c.code) }));

type Which = 'gender' | 'birthYear' | 'country';

export function useBasicFields({ username, values, onChange, locks = {}, hints, detectedCountry, detectedRegion }: Options) {
  const t = useT();
  const genders = genderItems(t);
  const genderLabel = (g: string) => genders.find((x) => x.key === g)?.label ?? '';
  const { colors, spacing } = useTheme();
  const [open, setOpen] = useState<Which | null>(null);

  const row = (which: Which, label: string, value: string, prefix?: string) => {
    const locked = !!locks[which];
    const note = locked ? t('profile.alreadyChanged') : hints && value ? t('profile.changeOnce') : null;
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
        <Text style={{ color: colors.textMuted, fontSize: 15 }}>{value ? `${prefix ? `${prefix} ` : ''}${value}` : t('profile.select')}</Text>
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
            <Text style={{ color: colors.text, fontSize: 17, flex: 1 }}>{t('profile.username')}</Text>
            <Text style={{ color: colors.textMuted, fontSize: 15 }}>@{username}</Text>
          </View>
        ) : null}
        {row('gender', t('profile.gender'), genderLabel(values.gender))}
        {row('birthYear', t('profile.birthYear'), values.birthYear)}
        {row('country', t('profile.country'), values.country ? countryName(values.country) : '', flagOf(values.country))}
      </Group>
      {detected ? <Text style={{ color: colors.textMuted, fontSize: 12, marginLeft: spacing.sm }}>{t('profile.detected', { place: detected })}</Text> : null}
    </View>
  );

  const close = () => setOpen(null);
  const pick = (which: Which) => (key: string) => {
    onChange({ [which]: key });
    close();
  };
  const sheet: ReactNode =
    open === 'gender' ? (
      <PickerSheet title={t('profile.gender')} items={genders} selected={values.gender} onPick={pick('gender')} onClose={close} />
    ) : open === 'birthYear' ? (
      <PickerSheet title={t('profile.birthYear')} items={birthYears()} selected={values.birthYear} onPick={pick('birthYear')} onClose={close} />
    ) : open === 'country' ? (
      <PickerSheet title={t('profile.country')} items={countryItems()} selected={values.country} searchable onPick={pick('country')} onClose={close} />
    ) : null;

  return { group, sheet };
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: 12 } });
