package com.talkin.chat;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.assertInstanceOf;

class AzureProviderSelectionTest {

    @Nested
    @SpringBootTest(properties = {"talkin.translation.provider=azure", "talkin.azure.translator.key=k"})
    class AzureWithKey {
        @Autowired TranslationProvider provider;

        @Test
        void usesAzure() { assertInstanceOf(AzureTranslationProvider.class, provider); }
    }

    @Nested
    @SpringBootTest(properties = {"talkin.translation.provider=azure", "talkin.azure.translator.key="})
    class AzureWithoutKey {
        @Autowired TranslationProvider provider;

        @Test
        void fallsBackToStub() { assertInstanceOf(StubTranslationProvider.class, provider); }
    }

    @Nested
    @SpringBootTest(properties = {"talkin.translation.provider=stub", "talkin.azure.translator.key=k"})
    class StubSelected {
        @Autowired TranslationProvider provider;

        @Test
        void usesStub() { assertInstanceOf(StubTranslationProvider.class, provider); }
    }
}
