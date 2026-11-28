package com.hireloop.repository;

import com.hireloop.model.JobListing;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface JobListingRepository extends JpaRepository<JobListing, Long> {
    List<JobListing> findAllByOrderByMatchScoreDescCreatedAtDesc();
}
