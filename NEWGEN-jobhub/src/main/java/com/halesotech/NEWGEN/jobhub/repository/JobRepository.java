package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface JobRepository extends JpaRepository<Job, Long> {
    @Override
    @EntityGraph(attributePaths = {"employer"})
    List<Job> findAll();

    @Override
    @EntityGraph(attributePaths = {"employer"})
    Optional<Job> findById(Long id);

    @EntityGraph(attributePaths = {"employer"})
    List<Job> findByEmployer(User employer);

    @EntityGraph(attributePaths = {"employer"})
    @Query("SELECT j FROM Job j WHERE j.isActive = true AND j.isApproved = true " +
            "AND (:keyword IS NULL OR LOWER(j.title) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
            "OR LOWER(j.description) LIKE LOWER(CONCAT('%', :keyword, '%'))) " +
            "AND (:location IS NULL OR LOWER(j.location) LIKE LOWER(CONCAT('%', :location, '%')))")
    Page<Job> searchActiveJobs(@Param("keyword") String keyword, @Param("location") String location, Pageable pageable);

    @EntityGraph(attributePaths = {"employer"})
    List<Job> findByIsActiveTrue();

    @EntityGraph(attributePaths = {"employer"})
    List<Job> findByIsActiveTrueAndIsApprovedTrueOrderByCreatedAtDesc();

    Optional<Job> findFirstByDedupeHash(String dedupeHash);

    Optional<Job> findFirstBySourceNameAndExternalId(String sourceName, String externalId);
}
