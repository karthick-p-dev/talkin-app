package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TextTranslationCacheRepository extends JpaRepository<TextTranslationCache, TextTranslationCache.Key> {
}
