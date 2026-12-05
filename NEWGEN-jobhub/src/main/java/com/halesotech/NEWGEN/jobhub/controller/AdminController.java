package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.*;
import com.halesotech.NEWGEN.jobhub.repository.*;
import com.halesotech.NEWGEN.jobhub.service.JobAggregationService;
import com.halesotech.NEWGEN.jobhub.service.JobService;
import com.halesotech.NEWGEN.jobhub.service.NotificationService;
import com.halesotech.NEWGEN.jobhub.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserService userService;
    private final JobService jobService;
    private final JobRepository jobRepository;
    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final AuditLogRepository auditLogRepository;
    private final PaymentRepository paymentRepository;
    private final EmployerProfileRepository employerProfileRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final JobApplicationRepository applicationRepository;
    private final JobReportRepository jobReportRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final ContactTicketRepository contactTicketRepository;
    private final JobAggregationService aggregationService;
    private final NotificationService notificationService;

    @GetMapping("/overview")
    public ResponseEntity<Map<String, Object>> getOverview() {
        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", userService.getAllUsers().size());
        stats.put("totalStudents", studentProfileRepository.count());
        stats.put("totalEmployers", employerProfileRepository.count());
        stats.put("totalJobs", jobRepository.count());
        stats.put("activeJobs", jobRepository.findByIsActiveTrue().size());
        stats.put("totalApplications", applicationRepository.count());
        stats.put("openReports", jobReportRepository.findAll().stream().filter(r -> "OPEN".equals(r.getStatus())).count());
        stats.put("activeSubscriptions", subscriptionRepository.findAll().stream().filter(s -> "ACTIVE".equals(s.getStatus())).count());
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/users")
    public ResponseEntity<List<User>> getAllUsers() {
        return ResponseEntity.ok(userService.getAllUsers());
    }

    @PutMapping("/users/{userId}/toggle-status")
    public ResponseEntity<String> toggleUserStatus(@PathVariable Long userId) {
        return ResponseEntity.ok(userService.toggleUserStatus(userId));
    }

    @GetMapping("/employers")
    public ResponseEntity<List<EmployerProfile>> getEmployers() {
        return ResponseEntity.ok(employerProfileRepository.findAll());
    }

    @PatchMapping("/employers/{userId}/approve")
    @Transactional
    public ResponseEntity<Map<String, Object>> approveEmployer(@PathVariable Long userId) {
        User employer = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Employer user not found"));
        if (employer.getRole() != Role.HR) {
            throw new IllegalArgumentException("Target user is not an employer account.");
        }

        String adminEmail = SecurityContextHolder.getContext().getAuthentication() != null
                ? SecurityContextHolder.getContext().getAuthentication().getName()
                : null;
        User admin = adminEmail != null ? userRepository.findByEmail(adminEmail).orElse(null) : null;

        employer.setAccountStatus("ACTIVE");
        userRepository.save(employer);

        Company company = companyRepository.findByUser(employer).orElseGet(() -> Company.builder()
                .user(employer)
                .companyName(employer.getFullName())
                .build());
        company.setVerificationStatus("VERIFIED");
        company.setVerifiedBy(admin != null ? admin.getId() : null);
        company.setVerifiedAt(LocalDateTime.now());
        companyRepository.save(company);

        auditLogRepository.save(AuditLog.builder()
                .actorUserId(admin != null ? admin.getId() : null)
                .action("APPROVE_EMPLOYER")
                .targetType("USER")
                .targetId(employer.getId())
                .details("Approved employer " + employer.getEmail() + " (" + company.getCompanyName() + ")")
                .build());

        notificationService.notifyUser(
                employer,
                "Employer Account Approved",
                "Your company (" + company.getCompanyName() + ") is now VERIFIED. You can now post jobs on New Gen Job Hub.",
                "SYSTEM",
                "/post-job.html"
        );

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("userId", employer.getId());
        resp.put("accountStatus", employer.getAccountStatus());
        resp.put("verificationStatus", company.getVerificationStatus());
        resp.put("companyName", company.getCompanyName());
        resp.put("message", "Employer approved and verified.");
        return ResponseEntity.ok(resp);
    }

    @PatchMapping("/employers/{userId}/reject")
    @Transactional
    public ResponseEntity<Map<String, Object>> rejectEmployer(@PathVariable Long userId, @RequestBody(required = false) Map<String, String> body) {
        User employer = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Employer user not found"));
        String reason = body != null ? body.getOrDefault("reason", "Corporate verification declined.") : "Corporate verification declined.";
        employer.setAccountStatus("REJECTED");
        userRepository.save(employer);
        companyRepository.findByUser(employer).ifPresent(c -> {
            c.setVerificationStatus("REJECTED");
            companyRepository.save(c);
        });
        auditLogRepository.save(AuditLog.builder()
                .action("REJECT_EMPLOYER")
                .targetType("USER")
                .targetId(employer.getId())
                .details("Rejected employer " + employer.getEmail() + ": " + reason)
                .build());
        return ResponseEntity.ok(Map.of("userId", employer.getId(), "accountStatus", "REJECTED", "verificationStatus", "REJECTED"));
    }

    @GetMapping("/companies")
    public ResponseEntity<List<Company>> getCompanies() {
        return ResponseEntity.ok(companyRepository.findAll());
    }

    @GetMapping("/payments")
    public ResponseEntity<List<Payment>> getPaymentsLedger() {
        return ResponseEntity.ok(paymentRepository.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<AuditLog>> getAuditLogs() {
        return ResponseEntity.ok(auditLogRepository.findAll());
    }

    @GetMapping("/jobs")
    public ResponseEntity<List<Job>> getAllJobsForAdmin() {
        return ResponseEntity.ok(jobRepository.findAll());
    }

    @PutMapping("/jobs/{jobId}/approve")
    public ResponseEntity<Job> approveJob(@PathVariable Long jobId) {
        return ResponseEntity.ok(jobService.approveJob(jobId));
    }

    @PutMapping("/jobs/{jobId}/toggle-active")
    public ResponseEntity<Job> toggleJobActive(@PathVariable Long jobId) {
        return ResponseEntity.ok(jobService.toggleJobActive(jobId));
    }

    @GetMapping("/reports")
    public ResponseEntity<List<JobReport>> getReports() {
        return ResponseEntity.ok(jobReportRepository.findAllByOrderByCreatedAtDesc());
    }

    @PutMapping("/reports/{reportId}/resolve")
    public ResponseEntity<JobReport> resolveReport(@PathVariable Long reportId, @RequestParam(defaultValue = "RESOLVED") String status) {
        JobReport report = jobReportRepository.findById(reportId)
                .orElseThrow(() -> new RuntimeException("Report not found"));
        report.setStatus(status);
        return ResponseEntity.ok(jobReportRepository.save(report));
    }

    @GetMapping("/subscriptions")
    public ResponseEntity<List<Subscription>> getSubscriptions() {
        return ResponseEntity.ok(subscriptionRepository.findAll());
    }

    @GetMapping("/tickets")
    public ResponseEntity<List<ContactTicket>> getTickets() {
        return ResponseEntity.ok(contactTicketRepository.findAllByOrderByCreatedAtDesc());
    }

    @GetMapping("/applications")
    public ResponseEntity<List<Map<String, Object>>> getAllApplications() {
        List<Map<String, Object>> out = new java.util.ArrayList<>();
        for (JobApplication a : applicationRepository.findAll()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", a.getId());
            m.put("jobTitle", a.getJob() != null ? a.getJob().getTitle() : "");
            m.put("companyName", a.getJob() != null ? a.getJob().getCompanyName() : "");
            m.put("studentName", a.getStudent() != null ? a.getStudent().getFullName() : "");
            m.put("studentEmail", a.getStudent() != null ? a.getStudent().getEmail() : "");
            m.put("status", a.getStatus() != null ? a.getStatus().name() : "APPLIED");
            m.put("appliedAt", a.getAppliedAt());
            out.add(m);
        }
        return ResponseEntity.ok(out);
    }

    @PostMapping("/sync-feeds")
    public ResponseEntity<Map<String, Object>> syncFeeds() {
        return ResponseEntity.ok(aggregationService.syncPermittedPublicFeeds());
    }
}
