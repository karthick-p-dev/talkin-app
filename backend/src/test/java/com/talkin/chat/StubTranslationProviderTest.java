package com.talkin.chat;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

class StubTranslationProviderTest {
    @Test
    void returnsTheTextUnchangedWithNoLanguageTag() {
        StubTranslationProvider stub = new StubTranslationProvider();
        assertEquals("Hola, ¿cómo estás?", stub.translate("Hola, ¿cómo estás?", "en"));
        assertEquals("How are you?", stub.translate("How are you?", "ja"));
    }
}
