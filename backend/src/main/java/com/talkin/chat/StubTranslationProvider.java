package com.talkin.chat;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnMissingBean(value = TranslationProvider.class, ignored = StubTranslationProvider.class)
public class StubTranslationProvider implements TranslationProvider {
    @Override
    public String translate(String text, String targetLang) {
        return "[" + targetLang + "] " + text;
    }
}
