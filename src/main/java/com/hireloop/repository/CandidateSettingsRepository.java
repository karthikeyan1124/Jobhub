package com.hireloop.repository;

import com.hireloop.model.CandidateSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface CandidateSettingsRepository extends JpaRepository<CandidateSettings, Long> {
    Optional<CandidateSettings> findByUserEmailIgnoreCase(String userEmail);
}
