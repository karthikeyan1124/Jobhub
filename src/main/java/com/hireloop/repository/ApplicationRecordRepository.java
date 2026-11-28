package com.hireloop.repository;

import com.hireloop.model.ApplicationRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApplicationRecordRepository extends JpaRepository<ApplicationRecord, Long> {
    List<ApplicationRecord> findByCandidateEmailIgnoreCaseOrderByUpdatedAtDesc(String candidateEmail);
    List<ApplicationRecord> findAllByOrderByUpdatedAtDesc();
}
