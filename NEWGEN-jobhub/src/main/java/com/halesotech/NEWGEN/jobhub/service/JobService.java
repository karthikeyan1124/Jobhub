package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.JobRequest;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class JobService {

    private final JobRepository jobRepository;
    private final UserRepository userRepository;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    // --- HR Methods ---
    public Job createJob(JobRequest request) {
        User hrUser = getCurrentUser();

        Job job = Job.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .location(request.getLocation())
                .jobType(request.getJobType())
                .salary(request.getSalary())
                .experienceRequired(request.getExperienceRequired())
                .employer(hrUser)
                .isActive(true)
                .build();

        return jobRepository.save(job);
    }

    public List<Job> getMyJobs() {
        User hrUser = getCurrentUser();
        return jobRepository.findByEmployer(hrUser);
    }

    // --- Student Methods ---
    public org.springframework.data.domain.Page<Job> getAllActiveJobs(String keyword, String location, int page, int size) {
        org.springframework.data.domain.Pageable pageable = org.springframework.data.domain.PageRequest.of(page, size);
        return jobRepository.searchActiveJobs(keyword, location, pageable);
    }


    public Job approveJob(Long jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));
        job.setApproved(true);
        return jobRepository.save(job);
    }

}