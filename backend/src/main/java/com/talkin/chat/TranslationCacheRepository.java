package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TranslationCacheRepository extends JpaRepository<TranslationCache, TranslationCache.Key> {
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("delete from TranslationCache t where t.messageId = :id")
    void deleteByMessageId(@org.springframework.data.repository.query.Param("id") Long id);
}
