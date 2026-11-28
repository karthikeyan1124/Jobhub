package com.hireloop.repository;

import com.hireloop.model.SavedSearch;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SavedSearchRepository extends JpaRepository<SavedSearch, Long> {
    List<SavedSearch> findAllByOrderByCreatedAtDesc();
}
