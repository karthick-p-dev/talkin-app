import { ReactNode, useEffect, useRef, useState } from 'react';
import { Modal, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { ApiClient } from '../../../api/client';
import { MIN_CHARS } from '../../../api/translate';
import { useT } from '../../../i18n';
import { useTheme } from '../../../theme';
import { getMe, updateMe } from '../../me/meApi';
import { TranslateLanguagePage } from './TranslateLanguagePage';
import { TranslateButton, TranslationBlock } from './TranslateParts';
import { defaultTarget, setDefaultTarget, useTextTranslate } from './useTextTranslate';

export type TranslatableKind = 'message' | 'moment' | 'comment' | 'About' | 'topic';

interface Props {
  api: ApiClient;
  text: string;
  kind: TranslatableKind;
  /** Own text never gets an icon. */
  mine?: boolean;
  myLang?: string | null;
  theirLang?: string | null;
  /** Show the translated line at once when the text is in another language. */
  auto?: boolean;
  /** Changes from 0 to a new number to open the translation, e.g. from a menu row. */
  openSignal?: number;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  textTestID?: string;
  prefix?: ReactNode;
  small?: boolean;
}

export function TranslatableText({ api, text, kind, mine, myLang, theirLang, auto, openSignal, style, numberOfLines, textTestID, prefix, small }: Props) {
  const tr = useT();
  const { spacing } = useTheme();
  const t = useTextTranslate(api, text, myLang, !!auto && !mine);
  const [page, setPage] = useState(false);
  const seen = useRef(openSignal ?? 0);
  const entry = t.entry;
  const can = !mine && text.trim().length >= MIN_CHARS;

  useEffect(() => {
    if ((openSignal ?? 0) !== seen.current) {
      seen.current = openSignal ?? 0;
      if (can) t.open();
    }
  });

  const onPick = (code: string, all: boolean) => {
    setPage(false);
    t.pick(code);
    if (!all) return;
    setDefaultTarget(api, code);
    getMe(api)
      .then((me) => updateMe(api, me, { appLanguage: me.appLanguage ?? undefined, translateTo: code, autoTranslate: me.autoTranslate ?? undefined }))
      .catch(() => {});
  };

  const current = entry?.lang ?? defaultTarget(api, myLang);
  return (
    <View>
      <View style={styles.row}>
        <Text testID={textTestID} numberOfLines={numberOfLines} style={[style, styles.text]}>
          {prefix}
          {text}
        </Text>
        {can && !entry?.open ? <TranslateButton small={small} label={tr(`chat.translateKind.${kind}`)} onPress={t.toggle} /> : null}
      </View>
      {entry?.open ? <TranslationBlock entry={entry} code={current} onChip={() => setPage(true)} onFold={t.toggle} onRetry={t.retry} /> : null}
      {page ? (
        <Modal visible animationType="slide" onRequestClose={() => setPage(false)}>
          <View style={{ flex: 1, paddingTop: spacing.lg }}>
            <TranslateLanguagePage selected={current} mine={myLang ?? null} theirs={theirLang ?? null} allLabel={tr('chat.langPage.useForEverything')} onPick={onPick} onBack={() => setPage(false)} />
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  text: { flexShrink: 1 },
});
