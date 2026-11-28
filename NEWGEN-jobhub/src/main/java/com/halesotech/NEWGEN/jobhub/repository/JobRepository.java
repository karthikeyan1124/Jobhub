package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface JobRepository extends JpaRepository<Job, Long> {
    // Find all jobs posted by a specific HR user
    List<Job> findByEmployer(User employer);

    // Find all active jobs (for students to browse)


    @Query("SELECT j FROM Job j WHERE j.isActive = true AND j.isApproved = true " +
            "AND (:keyword IS NULL OR LOWER(j.title) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
            "OR LOWER(j.description) LIKE LOWER(CONCAT('%', :keyword, '%'))) " +
            "AND (:location IS NULL OR LOWER(j.location) LIKE LOWER(CONCAT('%', :location, '%')))")
    Page<Job> searchActiveJobs(@Param("keyword") String keyword, @Param("location") String location, Pageable pageable);

    List<Job> findByIsActiveTrue();
}