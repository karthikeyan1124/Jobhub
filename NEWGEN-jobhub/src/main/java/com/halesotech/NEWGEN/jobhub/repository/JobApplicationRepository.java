package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.JobApplication;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface JobApplicationRepository extends JpaRepository<JobApplication, Long> {
    List<JobApplication> findByStudent(User student);
    List<JobApplication> findByJob(Job job);
    Optional<JobApplication> findByJobAndStudent(Job job, User student);
}