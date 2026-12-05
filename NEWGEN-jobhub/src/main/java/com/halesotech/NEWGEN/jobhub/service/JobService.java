package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.JobRequest;
import com.halesotech.NEWGEN.jobhub.entity.EmployerProfile;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.JobReport;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.EmployerProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.JobReportRepository;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class JobService {

    private final JobRepository jobRepository;
    private final UserRepository userRepository;
    private final EmployerProfileRepository employerProfileRepository;
    private final JobReportRepository jobReportRepository;
    private final JobAggregationService aggregationService;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    // --- HR Methods ---
    public Job createJob(JobRequest request) {
        User hrUser = getCurrentUser();
        if (hrUser.getRole().name().equals("HR") && !"ACTIVE".equalsIgnoreCase(hrUser.getAccountStatus())) {
            throw new SecurityException("Employer account is PENDING_VERIFICATION. Admin approval is required before posting jobs.");
        }
        String company = request.getCompanyName();
        if (company == null || company.isBlank()) {
            company = employerProfileRepository.findByUser(hrUser)
                    .map(EmployerProfile::getCompanyName)
                    .filter(c -> c != null && !c.isBlank())
                    .orElse(hrUser.getFullName());
        }
        String dedupeHash = aggregationService.computeDedupeHash(request.getTitle(), company, request.getLocation());
        if (jobRepository.findFirstByDedupeHash(dedupeHash).isPresent()) {
            throw new RuntimeException("A similar active listing for this role, company, and location already exists.");
        }
        String applyUrl = request.getApplyUrl();
        if (applyUrl != null && !applyUrl.isBlank() && !aggregationService.isValidApplicationUrl(applyUrl)) {
            throw new IllegalArgumentException("Invalid application URL. Must begin with http://, https://, or /.");
        }

        Job job = Job.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .location(request.getLocation())
                .jobType(request.getJobType() != null ? request.getJobType() : "Full-time")
                .salary(request.getSalary())
                .experienceRequired(request.getExperienceRequired())
                .companyName(company)
                .companyLogoUrl(request.getCompanyLogoUrl())
                .qualification(request.getQualification())
                .specialization(request.getSpecialization())
                .skillsRequired(request.getSkillsRequired())
                .salaryMin(request.getSalaryMin())
                .salaryMax(request.getSalaryMax())
                .employmentType(request.getEmploymentType() != null ? request.getEmploymentType() : "Full-day")
                .workMode(request.getWorkMode() != null ? request.getWorkMode() : "Office")
                .isInternship(Boolean.TRUE.equals(request.getIsInternship()))
                .category(request.getCategory() != null ? request.getCategory() : "General")
                .experienceMinYears(request.getExperienceMinYears())
                .experienceMaxYears(request.getExperienceMaxYears())
                .applicationDeadline(request.getApplicationDeadline() != null ? request.getApplicationDeadline() : LocalDate.now().plusDays(30))
                .applyUrl(applyUrl)
                .sourceName("Direct Employer")
                .dedupeHash(dedupeHash)
                .isVerifiedEmployer(true)
                .employer(hrUser)
                .isActive(true)
                .build();

        return jobRepository.save(job);
    }

    public Job updateJob(Long jobId, JobRequest request) {
        User current = getCurrentUser();
        Job job = getJobById(jobId);
        boolean isAdmin = current.getRole().name().equals("ADMIN");
        if (!isAdmin && !job.getEmployer().getEmail().equals(current.getEmail())) {
            throw new SecurityException("Not authorized to edit this listing.");
        }
        if (request.getTitle() != null) job.setTitle(request.getTitle());
        if (request.getDescription() != null) job.setDescription(request.getDescription());
        if (request.getLocation() != null) job.setLocation(request.getLocation());
        if (request.getJobType() != null) job.setJobType(request.getJobType());
        if (request.getSalary() != null) job.setSalary(request.getSalary());
        if (request.getExperienceRequired() != null) job.setExperienceRequired(request.getExperienceRequired());
        if (request.getQualification() != null) job.setQualification(request.getQualification());
        if (request.getSkillsRequired() != null) job.setSkillsRequired(request.getSkillsRequired());
        if (request.getSalaryMin() != null) job.setSalaryMin(request.getSalaryMin());
        if (request.getSalaryMax() != null) job.setSalaryMax(request.getSalaryMax());
        if (request.getWorkMode() != null) job.setWorkMode(request.getWorkMode());
        if (request.getEmploymentType() != null) job.setEmploymentType(request.getEmploymentType());
        if (request.getApplicationDeadline() != null) job.setApplicationDeadline(request.getApplicationDeadline());
        return jobRepository.save(job);
    }

    public void deleteOrSuspendJob(Long jobId) {
        User current = getCurrentUser();
        Job job = getJobById(jobId);
        boolean isAdmin = current.getRole().name().equals("ADMIN");
        if (!isAdmin && !job.getEmployer().getEmail().equals(current.getEmail())) {
            throw new SecurityException("Not authorized to suspend this listing.");
        }
        job.setActive(false);
        jobRepository.save(job);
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

    public Job getJobById(Long jobId) {
        return jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));
    }

    public JobReport reportJob(Long jobId, String reason, String details, String reporterEmail) {
        Job job = getJobById(jobId);
        return jobReportRepository.save(JobReport.builder()
                .job(job)
                .reason(reason == null || reason.isBlank() ? "Suspicious or expired listing" : reason)
                .details(details)
                .reporterEmail(reporterEmail)
                .status("OPEN")
                .build());
    }

    public Job approveJob(Long jobId) {
        Job job = getJobById(jobId);
        job.setApproved(true);
        job.setActive(true);
        return jobRepository.save(job);
    }

    public Job toggleJobActive(Long jobId) {
        Job job = getJobById(jobId);
        job.setActive(!job.isActive());
        return jobRepository.save(job);
    }
}