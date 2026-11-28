package com.hireloop.controller;

import com.hireloop.model.ResumeProfile;
import com.hireloop.repository.ResumeProfileRepository;
import com.hireloop.service.AuthTokenService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api/resume")
public class ResumeController {

    private final ResumeProfileRepository resumeRepo;
    private final AuthTokenService tokenService;

    public ResumeController(ResumeProfileRepository resumeRepo, AuthTokenService tokenService) {
        this.resumeRepo = resumeRepo;
        this.tokenService = tokenService;
    }

    @GetMapping
    public ResponseEntity<ResumeProfile> getResume(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile profile = resumeRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> resumeRepo.findByUserEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL)
                        .orElseGet(() -> createBlankResume(email)));
        return ResponseEntity.ok(profile);
    }

    @PutMapping
    public ResponseEntity<ResumeProfile> saveResume(@RequestBody ResumeProfile incoming,
                                                    @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile profile = resumeRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> createBlankResume(email));

        if (incoming.getFullName() != null) profile.setFullName(incoming.getFullName());
        if (incoming.getTitle() != null) profile.setTitle(incoming.getTitle());
        if (incoming.getEmail() != null) profile.setEmail(incoming.getEmail());
        if (incoming.getLocation() != null) profile.setLocation(incoming.getLocation());
        if (incoming.getGithubUrl() != null) profile.setGithubUrl(incoming.getGithubUrl());
        if (incoming.getLinkedinUrl() != null) profile.setLinkedinUrl(incoming.getLinkedinUrl());
        if (incoming.getWebsiteUrl() != null) profile.setWebsiteUrl(incoming.getWebsiteUrl());
        if (incoming.getSummary() != null) profile.setSummary(incoming.getSummary());
        if (incoming.getExperienceJson() != null) profile.setExperienceJson(incoming.getExperienceJson());
        if (incoming.getSkillsJson() != null) profile.setSkillsJson(incoming.getSkillsJson());

        profile.setAtsScore(computeAtsScore(profile));
        profile.setUpdatedAt(Instant.now());
        return ResponseEntity.ok(resumeRepo.save(profile));
    }

    @PostMapping("/optimize")
    public ResponseEntity<Map<String, Object>> optimize(@RequestBody(required = false) Map<String, String> body,
                                                        @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile profile = resumeRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> resumeRepo.findByUserEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL)
                        .orElseGet(() -> createBlankResume(email)));

        int nextScore = Math.min(99, (profile.getAtsScore() != null ? profile.getAtsScore() : 88) + 3);
        profile.setAtsScore(nextScore);
        if (body != null && body.get("summary") != null && !body.get("summary").isBlank()) {
            profile.setSummary(body.get("summary"));
        }
        profile.setUpdatedAt(Instant.now());
        resumeRepo.save(profile);

        return ResponseEntity.ok(Map.of(
                "atsScore", nextScore,
                "suggestedBullet", "Engineered deterministic CRDT state reconciliation reducing conflict resolution overhead by 58% across 1.2M DAU.",
                "missingKeywords", new String[]{"Zero-Copy Serialization", "OpenTelemetry", "WebAssembly"},
                "resume", profile
        ));
    }

    @PostMapping("/apply-tuner")
    public ResponseEntity<Map<String, Object>> applyTuner(@RequestBody(required = false) Map<String, Object> body,
                                                          @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile profile = resumeRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> resumeRepo.findByUserEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL)
                        .orElseGet(() -> createBlankResume(email)));

        int count = body != null && body.get("fixesCount") != null
                ? Integer.parseInt(String.valueOf(body.get("fixesCount")))
                : 1;
        profile.setAppliedTunerFixes((profile.getAppliedTunerFixes() != null ? profile.getAppliedTunerFixes() : 0) + count);
        profile.setAtsScore(Math.min(99, (profile.getAtsScore() != null ? profile.getAtsScore() : 90) + count));
        profile.setUpdatedAt(Instant.now());
        resumeRepo.save(profile);

        return ResponseEntity.ok(Map.of(
                "atsScore", profile.getAtsScore(),
                "appliedTunerFixes", profile.getAppliedTunerFixes(),
                "status", "SYNCED_TO_MASTER"
        ));
    }

    @PostMapping("/cover-letter")
    public ResponseEntity<Map<String, Object>> generateCoverLetter(@RequestBody(required = false) Map<String, Object> body,
                                                                   @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        ResumeProfile profile = resumeRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> resumeRepo.findByUserEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL)
                        .orElseGet(() -> createBlankResume(email)));

        String company = body != null ? String.valueOf(body.getOrDefault("company", "Linear")) : "Linear";
        String role = body != null ? String.valueOf(body.getOrDefault("role", "Staff Founding Engineer")) : "Staff Founding Engineer";
        String tone = body != null ? String.valueOf(body.getOrDefault("tone", "impactful")) : "impactful";
        boolean useResume = body == null || !Boolean.FALSE.equals(body.get("useResume"));
        boolean usePortfolio = body != null && Boolean.TRUE.equals(body.get("usePortfolio"));
        String name = profile.getFullName() != null ? profile.getFullName() : "Alex Chen";

        StringBuilder letter = new StringBuilder();
        letter.append("Dear ").append(company).append(" Hiring Team,\n\n");
        if ("technical".equalsIgnoreCase(tone)) {
            letter.append("I am excited to apply for the ").append(role).append(" role at ").append(company).append(". ");
            if (useResume) {
                letter.append("In my recent work as ").append(profile.getTitle() != null ? profile.getTitle() : "Staff Engineer")
                        .append(", I reduced p99 sync latency by 64% across 1.2M concurrent sessions using Rust, Java 21, Spring Boot, and CRDT delta compression. ");
            }
        } else {
            letter.append("I'm ").append(name).append(", and I'd love to help accelerate ").append(company)
                    .append("'s engineering roadmap as a ").append(role).append(". ");
            if (useResume) {
                letter.append("My background spans distributed systems, multi-region PostgreSQL/Kafka pipelines, and 99.99% reliability at scale. ");
            }
        }
        if (usePortfolio && profile.getGithubUrl() != null) {
            letter.append("You can inspect my production architecture benchmarks and open-source repositories at ")
                    .append(profile.getGithubUrl()).append(". ");
        }
        letter.append("\n\nThank you for your time and consideration — I look forward to connecting.\n\nBest regards,\n").append(name);

        return ResponseEntity.ok(Map.of(
                "draft", letter.toString(),
                "company", company,
                "role", role,
                "status", "DRAFT_READY"
        ));
    }

    private int computeAtsScore(ResumeProfile p) {
        int score = 74;
        if (p.getFullName() != null && !p.getFullName().isBlank()) score += 4;
        if (p.getSummary() != null && p.getSummary().length() > 60) score += 8;
        if (p.getGithubUrl() != null && !p.getGithubUrl().isBlank()) score += 4;
        if (p.getLinkedinUrl() != null && !p.getLinkedinUrl().isBlank()) score += 4;
        if (p.getSkillsJson() != null && p.getSkillsJson().length() > 10) score += 5;
        return Math.min(99, score);
    }

    private ResumeProfile createBlankResume(String email) {
        ResumeProfile r = new ResumeProfile();
        r.setUserEmail(email);
        r.setEmail(email);
        r.setAtsScore(85);
        return r;
    }
}
