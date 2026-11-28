package com.hireloop.repository;

import com.hireloop.model.DossierNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DossierNoteRepository extends JpaRepository<DossierNote, Long> {
    List<DossierNote> findByCandidateSlugOrderByCreatedAtAsc(String candidateSlug);
}
