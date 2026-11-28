package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.ApplyJobRequest;
import com.halesotech.NEWGEN.jobhub.entity.JobApplication;
import com.halesotech.NEWGEN.jobhub.service.ApplicationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/applications")
@RequiredArgsConstructor
public class ApplicationController {

    private final ApplicationService applicationService;

    // Student: Apply for a job
    @PostMapping("/job/{jobId}")
    public ResponseEntity<JobApplication> apply(@PathVariable Long jobId, @RequestBody ApplyJobRequest request) {
        return ResponseEntity.ok(applicationService.applyForJob(jobId, request));
    }

    // Student: View own applications
    @GetMapping("/my-applications")
    public ResponseEntity<List<JobApplication>> getMyApplications() {
        return ResponseEntity.ok(applicationService.getMyApplications());
    }

    // HR: View applicants for a specific job
    @GetMapping("/job/{jobId}")
    public ResponseEntity<List<JobApplication>> getApplicants(@PathVariable Long jobId) {
        return ResponseEntity.ok(applicationService.getApplicantsForJob(jobId));
    }

    // HR: Update application status (SHORTLISTED, REJECTED)
    @PutMapping("/{applicationId}/status")
    public ResponseEntity<JobApplication> updateStatus(@PathVariable Long applicationId, @RequestParam String status) {
        return ResponseEntity.ok(applicationService.updateApplicationStatus(applicationId, status));
    }
}