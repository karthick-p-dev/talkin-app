package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TranslationCacheRepository extends JpaRepository<TranslationCache, TranslationCache.Key> {
}
