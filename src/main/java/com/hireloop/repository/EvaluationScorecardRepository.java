package com.hireloop.repository;

import com.hireloop.model.EvaluationScorecard;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface EvaluationScorecardRepository extends JpaRepository<EvaluationScorecard, Long> {
    List<EvaluationScorecard> findByCandidateSlugOrderByCreatedAtDesc(String candidateSlug);
}
