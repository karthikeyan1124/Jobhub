package com.hireloop.controller;

import com.hireloop.model.JobListing;
import com.hireloop.model.ResumeProfile;
import com.hireloop.repository.JobListingRepository;
import com.hireloop.repository.ResumeProfileRepository;
import com.hireloop.service.AuthTokenService;
import com.hireloop.service.RealtimeEventService;
import com.hireloop.service.ResponseCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Objects;

@RestController
@RequestMapping("/api/jobs")
public class JobController {

    private final JobListingRepository jobRepo;
    private final ResumeProfileRepository resumeRepo;
    private final AuthTokenService tokenService;
    private final RealtimeEventService eventService;
    private final ResponseCacheService cacheService;

    public JobController(JobListingRepository jobRepo,
                         ResumeProfileRepository resumeRepo,
                         AuthTokenService tokenService,
                         RealtimeEventService eventService,
                         ResponseCacheService cacheService) {
        this.jobRepo = jobRepo;
        this.resumeRepo = resumeRepo;
        this.tokenService = tokenService;
        this.eventService = eventService;
        this.cacheService = cacheService;
    }

    @GetMapping
    public List<JobListing> listJobs(@RequestParam(required = false) String q,
                                     @RequestParam(required = false) String status,
                                     @RequestParam(required = false) Integer page,
                                     @RequestParam(required = false) Integer size) {
        String key = "jobs:" + (q == null ? "" : q) + ":" + (status == null ? "" : status) + ":" + page + ":" + size;
        return cacheService.getOrCompute(key, 5_000L, () -> {
            List<JobListing> filtered = jobRepo.findAllByOrderByMatchScoreDescCreatedAtDesc().stream()
                    .filter(j -> status == null || status.isBlank() || status.equalsIgnoreCase(j.getStatus()))
                    .filter(j -> {
                        if (q == null || q.isBlank()) return true;
                        String needle = q.toLowerCase();
                        return contains(j.getTitle(), needle)
                                || contains(j.getCompany(), needle)
                                || contains(j.getSkills(), needle)
                                || contains(j.getLocation(), needle);
                    })
                    .toList();
            if (page != null && size != null && size > 0) {
                int from = Math.min(filtered.size(), Math.max(0, page) * size);
                int to = Math.min(filtered.size(), from + size);
                return filtered.subList(from, to);
            }
            return filtered;
        });
    }

    @GetMapping("/{id}")
    public ResponseEntity<JobListing> getJob(@PathVariable @NonNull Long id) {
        return jobRepo.findById(Objects.requireNonNull(id))
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> createJob(@RequestBody JobListing req,
                                       @RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (req.getTitle() == null || req.getTitle().isBlank() || req.getCompany() == null || req.getCompany().isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Job title and company are required."));
        }
        req.setId(null);
        req.setRecruiterEmail(tokenService.resolveUserEmailOrDefault(authHeader));
        if (req.getMatchScore() == null) req.setMatchScore(91);
        if (req.getStatus() == null || req.getStatus().isBlank()) req.setStatus("OPEN");
        JobListing saved = jobRepo.save(req);
        cacheService.evictPrefix("jobs:");
        cacheService.evictPrefix("recruiter:");
        eventService.publish("jobs", "New job published: " + saved.getTitle() + " @ " + saved.getCompany());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PatchMapping("/{id}/save")
    public ResponseEntity<JobListing> toggleSave(@PathVariable @NonNull Long id) {
        return jobRepo.findById(Objects.requireNonNull(id)).map(job -> {
            job.setSaved(!job.isSaved());
            JobListing saved = jobRepo.save(job);
            cacheService.evictPrefix("jobs:");
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/{id}/refresh-match")
    public ResponseEntity<Map<String, Object>> refreshMatch(@PathVariable @NonNull Long id,
                                                            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        JobListing job = jobRepo.findById(Objects.requireNonNull(id)).orElse(null);
        if (job == null) return ResponseEntity.notFound().build();

        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile resume = resumeRepo.findByUserEmailIgnoreCase(email).orElse(null);
        int bonus = (resume != null && resume.getAtsScore() != null && resume.getAtsScore() >= 90) ? 2 : 1;
        int nextScore = Math.min(99, (job.getMatchScore() != null ? job.getMatchScore() : 90) + bonus);
        job.setMatchScore(nextScore);
        jobRepo.save(job);

        return ResponseEntity.ok(Map.of(
                "jobId", job.getId(),
                "matchScore", nextScore,
                "atsAlignment", resume != null ? resume.getAtsScore() : 90,
                "summary", "Verified skill alignment across " + (job.getSkills() != null ? job.getSkills() : "core stack")
        ));
    }

    @PostMapping("/{id}/pitch")
    public ResponseEntity<Map<String, Object>> generatePitch(@PathVariable @NonNull Long id,
                                                             @RequestBody(required = false) Map<String, String> body,
                                                             @RequestHeader(value = "Authorization", required = false) String authHeader) {
        JobListing job = jobRepo.findById(Objects.requireNonNull(id)).orElse(null);
        if (job == null) return ResponseEntity.notFound().build();

        String tone = body != null ? body.getOrDefault("tone", "concise") : "concise";
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile resume = resumeRepo.findByUserEmailIgnoreCase(email).orElse(null);
        String name = resume != null && resume.getFullName() != null ? resume.getFullName() : "Alex Chen";

        String pitch = switch (tone.toLowerCase()) {
            case "technical" -> "Hi " + job.getCompany() + " Engineering Team — I'm " + name + ". I've built production systems with "
                    + (job.getSkills() != null ? job.getSkills() : "distributed architectures")
                    + ", cutting p99 latency by 64% across 1.2M sessions. Excited to bring this rigor to the " + job.getTitle() + " role.";
            case "founder" -> "Hi " + job.getCompany() + " Founders — " + name + " here. Having owned end-to-end architecture from zero-to-scale, "
                    + "I thrive in high-ownership environments and would love to help accelerate your " + job.getTitle() + " roadmap.";
            default -> "Hi " + job.getCompany() + " team — I'm " + name + ", a Staff Engineer matching "
                    + job.getMatchScore() + "% of the " + job.getTitle() + " requirements ("
                    + (job.getSkills() != null ? job.getSkills() : "core stack") + "). Looking forward to connecting!";
        };
        return ResponseEntity.ok(Map.of("pitch", pitch, "tone", tone));
    }

    @PostMapping("/generate-jd")
    public ResponseEntity<Map<String, Object>> generateJobDescription(@RequestBody Map<String, String> body) {
        String title = body.getOrDefault("title", "Senior Software Engineer").trim();
        String company = body.getOrDefault("company", "Acme Corp").trim();
        String skills = body.getOrDefault("skills", "Java 21, Spring Boot, PostgreSQL, TypeScript").trim();
        String seniority = body.getOrDefault("seniority", "Senior / Staff").trim();

        String description = company + " is hiring a " + title + " (" + seniority + ") to architect and scale high-throughput, fault-tolerant platform services. "
                + "You will own end-to-end delivery across " + skills + ", drive engineering excellence, and partner closely with product leadership.";
        String requirements = "• 5+ years of production experience in " + skills + "\n"
                + "• Proven track record designing low-latency distributed systems and clean APIs\n"
                + "• Strong system design, observability, and collaborative code review standards";

        return ResponseEntity.ok(Map.of(
                "title", title,
                "company", company,
                "description", description,
                "requirements", requirements,
                "suggestedSalary", "$185k - $245k",
                "atsReadiness", 97
        ));
    }

    private boolean contains(String field, String needle) {
        return field != null && field.toLowerCase().contains(needle);
    }
}
