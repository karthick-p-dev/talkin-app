package com.talkin.chat;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TranslationUsageRepository extends JpaRepository<TranslationUsage, TranslationUsage.Key> {
}
