import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ApiClient } from '../../api/client';
import { translateText } from '../../api/translate';
import { useTheme } from '../../theme';
import { Icon } from '../../ui';
import { getMe } from '../me/meApi';

type State = { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; text: string; shown: boolean } | { kind: 'error'; message: string };

export function AboutTranslate({ api, text }: { api: ApiClient; text: string }) {
  const { colors } = useTheme();
  const [s, setS] = useState<State>({ kind: 'idle' });

  async function translate() {
    setS({ kind: 'busy' });
    try {
      const me = await getMe(api);
      const lang = me.translateTo || me.nativeLang || 'en';
      const r = await translateText(api, text, lang);
      if (r.isTranslated) setS({ kind: 'done', text: r.translated, shown: true });
      else if (r.reason === 'DAILY_LIMIT') setS({ kind: 'error', message: 'Daily translation limit reached' });
      else setS({ kind: 'error', message: 'Translation is not available right now.' });
    } catch {
      setS({ kind: 'error', message: 'Could not translate. Please try again.' });
    }
  }

  const label = (t: string) => <Text style={{ color: colors.text, fontSize: 12, fontWeight: '600' }}>{t}</Text>;
  const done = s.kind === 'done' ? s : null;

  return (
    <View style={{ gap: 6 }}>
      {done?.shown ? (
        <View testID="about-translation" style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
          <Icon name="globe-outline" size={14} color={colors.textMuted} />
          <Text style={{ color: colors.textMuted, fontSize: 14, lineHeight: 20, flex: 1 }}>{done.text}</Text>
        </View>
      ) : null}
      {done ? (
        <Pressable accessibilityRole="button" accessibilityLabel={done.shown ? 'Show original' : 'Translate'} onPress={() => setS({ ...done, shown: !done.shown })}>
          {label(done.shown ? 'Show original' : 'Translate')}
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Translate" disabled={s.kind === 'busy'} onPress={translate}>
          {label(s.kind === 'busy' ? 'Translating…' : 'Translate')}
        </Pressable>
      )}
      {s.kind === 'error' ? <Text accessibilityRole="alert" style={{ color: colors.textMuted, fontSize: 11 }}>{s.message}</Text> : null}
    </View>
  );
}
