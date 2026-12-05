package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.ApplyJobRequest;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.JobApplication;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobApplicationRepository;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class ApplicationService {

    private final JobApplicationRepository applicationRepository;
    private final JobRepository jobRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    // --- Student Methods ---

    public JobApplication applyForJob(Long jobId, ApplyJobRequest request) {
        User student = getCurrentUser();
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));

        // Check if already applied (DB unique constraint will also stop it, but this gives a nice error)
        if (applicationRepository.findByJobAndStudent(job, student).isPresent()) {
            throw new RuntimeException("You have already applied for this job!");
        }

        JobApplication application = JobApplication.builder()
                .job(job)
                .student(student)
                .coverLetter(request != null ? request.getCoverLetter() : "")
                .build();

        JobApplication saved = applicationRepository.save(application);
        job.setApplicantCount((job.getApplicantCount() != null ? job.getApplicantCount() : 0) + 1);
        jobRepository.save(job);

        notificationService.notifyUser(
                student,
                "Application Submitted",
                "You applied for " + job.getTitle() + " at " + (job.getCompanyName() != null ? job.getCompanyName() : "Employer") + ".",
                "APPLICATION",
                "/applications.html"
        );
        return saved;
    }

    public List<JobApplication> getMyApplications() {
        User student = getCurrentUser();
        return applicationRepository.findByStudent(student);
    }

    // --- HR Methods ---

    public List<JobApplication> getApplicantsForJob(Long jobId) {
        User hrUser = getCurrentUser();
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));

        // Ensure the HR owns this job by comparing Emails (safer than IDs with proxies)
        if (!job.getEmployer().getEmail().equals(hrUser.getEmail())) {
            throw new RuntimeException("You are not authorized to view applicants for this job. Job belongs to: " + job.getEmployer().getEmail());
        }

        return applicationRepository.findByJob(job);
    }

    public JobApplication updateApplicationStatus(Long applicationId, String status) {
        User hrUser = getCurrentUser();
        JobApplication application = applicationRepository.findById(applicationId)
                .orElseThrow(() -> new RuntimeException("Application not found"));

        // Ensure the HR owns the job by comparing Emails
        if (!application.getJob().getEmployer().getEmail().equals(hrUser.getEmail())) {
            throw new RuntimeException("You are not authorized to update this application. Job belongs to: " + application.getJob().getEmployer().getEmail());
        }

        try {
            application.setStatus(JobApplication.ApplicationStatus.valueOf(status.toUpperCase()));
        } catch (IllegalArgumentException e) {
            throw new RuntimeException("Invalid status. Must be APPLIED, SHORTLISTED, or REJECTED.");
        }

        JobApplication updated = applicationRepository.save(application);
        notificationService.notifyUser(
                application.getStudent(),
                "Application Update: " + updated.getStatus().name(),
                "Your application for " + application.getJob().getTitle() + " is now " + updated.getStatus().name() + ".",
                "APPLICATION",
                "/applications.html"
        );
        return updated;
    }
}