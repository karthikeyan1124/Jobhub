package com.hireloop.repository;

import com.hireloop.model.ClientSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ClientSubmissionRepository extends JpaRepository<ClientSubmission, Long> {
    List<ClientSubmission> findAllByOrderByUpdatedAtDesc();
    Optional<ClientSubmission> findByClientNameIgnoreCaseAndCandidateSlug(String clientName, String candidateSlug);
}
