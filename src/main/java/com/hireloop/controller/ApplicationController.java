package com.hireloop.controller;

import com.hireloop.model.ApplicationRecord;
import com.hireloop.model.JobListing;
import com.hireloop.repository.ApplicationRecordRepository;
import com.hireloop.repository.JobListingRepository;
import com.hireloop.service.AuthTokenService;
import com.hireloop.service.RealtimeEventService;
import com.hireloop.service.ResponseCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;

@RestController
@RequestMapping("/api/applications")
public class ApplicationController {

    private final ApplicationRecordRepository appRepo;
    private final JobListingRepository jobRepo;
    private final AuthTokenService tokenService;
    private final RealtimeEventService eventService;
    private final ResponseCacheService cacheService;

    public ApplicationController(ApplicationRecordRepository appRepo,
                                 JobListingRepository jobRepo,
                                 AuthTokenService tokenService,
                                 RealtimeEventService eventService,
                                 ResponseCacheService cacheService) {
        this.appRepo = appRepo;
        this.jobRepo = jobRepo;
        this.tokenService = tokenService;
        this.eventService = eventService;
        this.cacheService = cacheService;
    }

    @GetMapping
    public List<ApplicationRecord> list(@RequestParam(required = false) String stage,
                                        @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        List<ApplicationRecord> records = appRepo.findByCandidateEmailIgnoreCaseOrderByUpdatedAtDesc(email);
        if (records.isEmpty()) {
            records = appRepo.findAllByOrderByUpdatedAtDesc();
        }
        return records.stream()
                .filter(a -> stage == null || stage.isBlank() || "ALL".equalsIgnoreCase(stage) || stage.equalsIgnoreCase(a.getStage()))
                .toList();
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body,
                                    @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ApplicationRecord record = new ApplicationRecord();
        record.setCandidateEmail(email);
        record.setCandidateName(String.valueOf(body.getOrDefault("candidateName", "Alex Chen")));

        if (body.get("jobId") != null) {
            Long jobId = Objects.requireNonNull(Long.valueOf(String.valueOf(body.get("jobId"))));
            JobListing job = jobRepo.findById(jobId).orElse(null);
            if (job != null) {
                record.setJobId(job.getId());
                record.setJobTitle(job.getTitle());
                record.setCompany(job.getCompany());
                record.setLocation(job.getLocation());
                record.setSalaryRange(job.getSalaryRange());
                record.setMatchScore(job.getMatchScore());
            }
        }
        if (record.getJobTitle() == null) {
            record.setJobTitle(String.valueOf(body.getOrDefault("jobTitle", "")).trim());
        }
        if (record.getCompany() == null) {
            record.setCompany(String.valueOf(body.getOrDefault("company", "")).trim());
        }
        if (record.getJobTitle().isEmpty() || record.getCompany().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Job title and company are required."));
        }
        if (body.get("location") != null) record.setLocation(String.valueOf(body.get("location")));
        if (body.get("salaryRange") != null) record.setSalaryRange(String.valueOf(body.get("salaryRange")));
        if (body.get("pitchText") != null) record.setPitchText(String.valueOf(body.get("pitchText")));
        if (body.get("notes") != null) record.setNotes(String.valueOf(body.get("notes")));
        if (body.get("stage") != null) record.setStage(String.valueOf(body.get("stage")).toUpperCase());

        record.setAppliedAt(Instant.now());
        record.setUpdatedAt(Instant.now());
        ApplicationRecord saved = appRepo.save(record);
        cacheService.evictPrefix("recruiter:");
        eventService.publish("applications", "New application: " + saved.getCandidateName() + " → " + saved.getJobTitle());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PatchMapping("/{id}/stage")
    public ResponseEntity<ApplicationRecord> updateStage(@PathVariable @NonNull Long id,
                                                         @RequestBody Map<String, String> body) {
        String stage = body.getOrDefault("stage", "UNDER_REVIEW").toUpperCase();
        return appRepo.findById(Objects.requireNonNull(id)).map(app -> {
            app.setStage(stage);
            if (body.containsKey("notes")) {
                app.setNotes(body.get("notes"));
            }
            app.setUpdatedAt(Instant.now());
            ApplicationRecord saved = appRepo.save(app);
            cacheService.evictPrefix("recruiter:");
            eventService.publish("applications", "Stage updated: " + saved.getCandidateName() + " → " + stage);
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable @NonNull Long id) {
        Long safeId = Objects.requireNonNull(id);
        if (!appRepo.existsById(safeId)) return ResponseEntity.notFound().build();
        appRepo.deleteById(safeId);
        return ResponseEntity.noContent().build();
    }
}
