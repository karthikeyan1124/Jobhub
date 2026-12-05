package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.JobRequest;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.JobReport;
import com.halesotech.NEWGEN.jobhub.service.JobAggregationService;
import com.halesotech.NEWGEN.jobhub.service.JobService;
import com.halesotech.NEWGEN.jobhub.service.SmartJobSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/jobs")
@RequiredArgsConstructor
public class JobController {

    private final JobService jobService;
    private final SmartJobSearchService smartJobSearchService;
    private final JobAggregationService aggregationService;

    @PostMapping
    public ResponseEntity<Job> createJob(@RequestBody JobRequest request) {
        return ResponseEntity.ok(jobService.createJob(request));
    }

    @PutMapping("/{jobId}")
    public ResponseEntity<Job> updateJob(@PathVariable Long jobId, @RequestBody JobRequest request) {
        return ResponseEntity.ok(jobService.updateJob(jobId, request));
    }

    @DeleteMapping("/{jobId}")
    public ResponseEntity<Map<String, String>> suspendJob(@PathVariable Long jobId) {
        jobService.deleteOrSuspendJob(jobId);
        return ResponseEntity.ok(Map.of("message", "Job listing suspended."));
    }

    @GetMapping("/my-jobs")
    public ResponseEntity<List<Job>> getMyJobs() {
        return ResponseEntity.ok(jobService.getMyJobs());
    }

    @GetMapping
    public ResponseEntity<Page<Job>> getAllJobs(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String qualification,
            @RequestParam(required = false) String specialization,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String skills,
            @RequestParam(required = false) String employmentType,
            @RequestParam(required = false) String workMode,
            @RequestParam(required = false) Boolean internship,
            @RequestParam(required = false) String company,
            @RequestParam(required = false) Integer experienceMax,
            @RequestParam(required = false) Integer salaryMin,
            @RequestParam(required = false) Integer salaryMax,
            @RequestParam(required = false) Integer postedWithinDays,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "24") int size
    ) {
        String effectiveQuery = (q != null && !q.isBlank()) ? q : keyword;
        return ResponseEntity.ok(smartJobSearchService.searchJobs(
                effectiveQuery, location, qualification, specialization, category,
                skills, employmentType, workMode, internship, company,
                experienceMax, salaryMin, salaryMax, postedWithinDays, page, size
        ));
    }

    @GetMapping("/{jobId}")
    public ResponseEntity<Job> getJobDetail(@PathVariable Long jobId) {
        return ResponseEntity.ok(jobService.getJobById(jobId));
    }

    @GetMapping("/search/parse")
    public ResponseEntity<Map<String, Object>> parseNaturalQuery(@RequestParam String q) {
        return ResponseEntity.ok(smartJobSearchService.parseNaturalLanguageQuery(q));
    }

    @GetMapping("/salary-histogram")
    public ResponseEntity<List<Map<String, Object>>> getSalaryHistogram() {
        return ResponseEntity.ok(smartJobSearchService.getSalaryHistogram());
    }

    @PostMapping("/{jobId}/report")
    public ResponseEntity<JobReport> reportJob(@PathVariable Long jobId, @RequestBody Map<String, String> payload) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String reporter = (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getName()))
                ? auth.getName() : payload.getOrDefault("email", "guest@newgenjobhub.in");
        return ResponseEntity.ok(jobService.reportJob(jobId, payload.get("reason"), payload.get("details"), reporter));
    }

    @PostMapping("/aggregate/sync")
    public ResponseEntity<Map<String, Object>> syncPublicFeeds() {
        return ResponseEntity.ok(aggregationService.syncPermittedPublicFeeds());
    }

    @PostMapping("/aggregate/expire-check")
    public ResponseEntity<Map<String, Object>> runExpireCheck() {
        int expired = aggregationService.markExpiredJobs();
        return ResponseEntity.ok(Map.of("expiredCount", expired));
    }
}
