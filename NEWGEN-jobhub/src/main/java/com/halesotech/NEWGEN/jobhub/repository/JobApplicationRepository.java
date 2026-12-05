package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.JobApplication;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface JobApplicationRepository extends JpaRepository<JobApplication, Long> {
    @Override
    @EntityGraph(attributePaths = {"job", "job.employer", "student"})
    List<JobApplication> findAll();

    @Override
    @EntityGraph(attributePaths = {"job", "job.employer", "student"})
    Optional<JobApplication> findById(Long id);

    @EntityGraph(attributePaths = {"job", "job.employer", "student"})
    List<JobApplication> findByStudent(User student);

    @EntityGraph(attributePaths = {"job", "job.employer", "student"})
    List<JobApplication> findByJob(Job job);

    Optional<JobApplication> findByJobAndStudent(Job job, User student);
}