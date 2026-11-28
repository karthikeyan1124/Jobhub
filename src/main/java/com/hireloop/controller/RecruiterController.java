package com.hireloop.controller;

import com.hireloop.model.*;
import com.hireloop.repository.*;
import com.hireloop.service.AuthTokenService;
import com.hireloop.service.RealtimeEventService;
import com.hireloop.service.ResponseCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/recruiter")
public class RecruiterController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");

    private final UserAccountRepository userRepo;
    private final DossierNoteRepository noteRepo;
    private final InterviewScheduleRepository interviewRepo;
    private final EvaluationScorecardRepository scorecardRepo;
    private final JobListingRepository jobRepo;
    private final ApplicationRecordRepository appRepo;
    private final SavedSearchRepository savedSearchRepo;
    private final ClientSubmissionRepository clientSubRepo;
    private final AuthTokenService tokenService;
    private final RealtimeEventService eventService;
    private final ResponseCacheService cacheService;

    public RecruiterController(UserAccountRepository userRepo,
                               DossierNoteRepository noteRepo,
                               InterviewScheduleRepository interviewRepo,
                               EvaluationScorecardRepository scorecardRepo,
                               JobListingRepository jobRepo,
                               ApplicationRecordRepository appRepo,
                               SavedSearchRepository savedSearchRepo,
                               ClientSubmissionRepository clientSubRepo,
                               AuthTokenService tokenService,
                               RealtimeEventService eventService,
                               ResponseCacheService cacheService) {
        this.userRepo = userRepo;
        this.noteRepo = noteRepo;
        this.interviewRepo = interviewRepo;
        this.scorecardRepo = scorecardRepo;
        this.jobRepo = jobRepo;
        this.appRepo = appRepo;
        this.savedSearchRepo = savedSearchRepo;
        this.clientSubRepo = clientSubRepo;
        this.tokenService = tokenService;
        this.eventService = eventService;
        this.cacheService = cacheService;
    }

    // 1 & 2. Candidate Search & Sourcing (cached + optional pagination)
    @GetMapping("/candidates")
    public List<Map<String, Object>> listCandidates(@RequestParam(required = false) String q,
                                                    @RequestParam(required = false) Integer minMatch,
                                                    @RequestParam(required = false) String pool,
                                                    @RequestParam(required = false) String location,
                                                    @RequestParam(required = false) Integer page,
                                                    @RequestParam(required = false) Integer size) {
        String key = "recruiter:cands:" + (q == null ? "" : q) + ":" + minMatch + ":" + (pool == null ? "" : pool) + ":" + (location == null ? "" : location) + ":" + page + ":" + size;
        return cacheService.getOrCompute(key, 5_000L, () -> {
            List<Map<String, Object>> list = userRepo.findByRoleOrderByMatchScoreDesc("CANDIDATE").stream()
                    .filter(u -> minMatch == null || (u.getMatchScore() != null && u.getMatchScore() >= minMatch))
                    .filter(u -> pool == null || pool.isBlank() || "ALL".equalsIgnoreCase(pool) || pool.equalsIgnoreCase(u.getTalentPool()))
                    .filter(u -> location == null || location.isBlank() || contains(u.getLocation(), location.toLowerCase()))
                    .filter(u -> {
                        if (q == null || q.isBlank()) return true;
                        String needle = q.toLowerCase();
                        return contains(u.getFullName(), needle)
                                || contains(u.getTitle(), needle)
                                || contains(u.getSkills(), needle)
                                || contains(u.getLocation(), needle);
                    })
                    .map(this::toCandidateDto)
                    .toList();
            if (page != null && size != null && size > 0) {
                int from = Math.min(list.size(), Math.max(0, page) * size);
                int to = Math.min(list.size(), from + size);
                return list.subList(from, to);
            }
            return list;
        });
    }

    @PatchMapping("/candidates/{slug}/pool")
    public ResponseEntity<Map<String, Object>> updatePool(@PathVariable String slug,
                                                          @RequestBody Map<String, String> body) {
        String pool = body.getOrDefault("talentPool", "Core Engineering");
        return userRepo.findBySlug(slug).map(u -> {
            u.setTalentPool(pool);
            userRepo.save(u);
            cacheService.evictPrefix("recruiter:");
            eventService.publish("candidates", u.getFullName() + " moved to " + pool);
            return ResponseEntity.ok(toCandidateDto(u));
        }).orElse(ResponseEntity.notFound().build());
    }

    // Saved Searches (Tool 1: Candidate Search)
    @GetMapping("/saved-searches")
    public List<SavedSearch> listSavedSearches() {
        return savedSearchRepo.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping("/saved-searches")
    public ResponseEntity<SavedSearch> createSavedSearch(@RequestBody SavedSearch req) {
        if (req.getName() == null || req.getName().isBlank()) {
            req.setName((req.getQuery() != null && !req.getQuery().isBlank()) ? req.getQuery() : "Custom Search");
        }
        req.setId(null);
        int count = listCandidates(req.getQuery(), req.getMinMatch(), req.getTalentPool(), req.getLocation(), null, null).size();
        req.setResultCount(count);
        return ResponseEntity.status(HttpStatus.CREATED).body(savedSearchRepo.save(req));
    }

    @DeleteMapping("/saved-searches/{id}")
    public ResponseEntity<Void> deleteSavedSearch(@PathVariable @NonNull Long id) {
        Long safeId = Objects.requireNonNull(id);
        if (!savedSearchRepo.existsById(safeId)) return ResponseEntity.notFound().build();
        savedSearchRepo.deleteById(safeId);
        return ResponseEntity.noContent().build();
    }

    // 3. Resume Parsing & Bulk CSV Import (Tool 3)
    @PostMapping("/candidates/import")
    public ResponseEntity<Map<String, Object>> importCandidates(@RequestBody Map<String, Object> body) {
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) body.getOrDefault("candidates", List.of());
        return processImportedRows(rows, "CSV Bulk Import");
    }

    @PostMapping("/candidates/parse-resume")
    public ResponseEntity<Map<String, Object>> parseResumes(@RequestBody Map<String, String> body) {
        String rawText = body.getOrDefault("rawText", "").trim();
        if (rawText.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Resume text cannot be empty."));
        }
        String[] blocks = rawText.split("(?m)^---+$");
        List<Map<String, Object>> parsedRows = new ArrayList<>();
        String[] knownSkills = {"Java", "Spring Boot", "Rust", "TypeScript", "React", "Python", "PostgreSQL", "Kafka", "Kubernetes", "CRDTs", "Go", "AWS", "Docker"};

        for (String block : blocks) {
            String trimmed = block.trim();
            if (trimmed.isEmpty()) continue;
            List<String> lines = Arrays.stream(trimmed.split("\\r?\\n")).map(s -> s == null ? "" : s.trim()).filter(l -> !l.isEmpty()).toList();
            String fullName = lines.isEmpty() ? "Parsed Candidate" : lines.get(0).replaceAll("^(Name:|Candidate:)\\s*", "");
            Matcher emailMatcher = EMAIL_PATTERN.matcher(trimmed);
            String email = emailMatcher.find() ? emailMatcher.group().toLowerCase()
                    : fullName.toLowerCase().replaceAll("[^a-z0-9]+", ".") + "@parsed.hireloop.dev";
            String title = lines.size() > 1 && !lines.get(1).contains("@") ? lines.get(1) : "Senior Software Engineer";

            List<String> foundSkills = new ArrayList<>();
            for (String s : knownSkills) {
                if (trimmed.toLowerCase().contains(s.toLowerCase())) {
                    foundSkills.add(s);
                }
            }
            if (foundSkills.isEmpty()) foundSkills.add("Software Architecture");

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("fullName", fullName);
            row.put("email", email);
            row.put("title", title);
            row.put("location", trimmed.toLowerCase().contains("remote") ? "Remote" : "San Francisco, CA");
            row.put("skills", String.join(",", foundSkills));
            row.put("matchScore", Math.min(98, 84 + foundSkills.size() * 2));
            row.put("talentPool", "Parsed Resumes");
            parsedRows.add(row);
        }
        return processImportedRows(parsedRows, "Resume Parser");
    }

    private ResponseEntity<Map<String, Object>> processImportedRows(List<Map<String, Object>> rows, String sourceLabel) {
        List<Map<String, Object>> imported = new ArrayList<>();
        List<String> duplicates = new ArrayList<>();
        String defaultHash = tokenService.hashPassword("hireloop123");

        for (Map<String, Object> row : rows) {
            String email = String.valueOf(row.getOrDefault("email", "")).trim().toLowerCase();
            String fullName = String.valueOf(row.getOrDefault("fullName", "")).trim();
            if (email.isEmpty() || fullName.isEmpty()) continue;

            if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
                duplicates.add(email);
                continue;
            }

            UserAccount candidate = new UserAccount();
            candidate.setFullName(fullName);
            candidate.setEmail(email);
            candidate.setPasswordHash(defaultHash);
            candidate.setRole("CANDIDATE");
            candidate.setSlug(fullName.toLowerCase().replaceAll("[^a-z0-9]+", "-") + "-" + (System.currentTimeMillis() % 1000));
            candidate.setTitle(String.valueOf(row.getOrDefault("title", "Software Engineer")));
            candidate.setLocation(String.valueOf(row.getOrDefault("location", "Remote")));
            candidate.setSkills(String.valueOf(row.getOrDefault("skills", "Java,Spring Boot,React")));
            candidate.setExperienceYears(parseIntSafe(row.get("experienceYears"), 5));
            candidate.setMatchScore(parseIntSafe(row.get("matchScore"), 90));
            candidate.setTalentPool(String.valueOf(row.getOrDefault("talentPool", "Core Engineering")));
            candidate.setSource(sourceLabel);
            userRepo.save(candidate);
            imported.add(toCandidateDto(candidate));
        }

        if (!imported.isEmpty()) {
            cacheService.evictPrefix("recruiter:");
            eventService.publish("candidates", sourceLabel + ": added " + imported.size() + " candidate(s)");
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "importedCount", imported.size(),
                "duplicateCount", duplicates.size(),
                "duplicateEmails", duplicates,
                "importedCandidates", imported
        ));
    }

    @GetMapping("/candidates/{slug}")
    public ResponseEntity<Map<String, Object>> getDossier(@PathVariable String slug) {
        UserAccount u = userRepo.findBySlug(slug)
                .orElseGet(() -> userRepo.findBySlug("alex-chen").orElse(null));
        if (u == null) return ResponseEntity.notFound().build();

        Map<String, Object> dto = new LinkedHashMap<>(toCandidateDto(u));
        dto.put("notes", noteRepo.findByCandidateSlugOrderByCreatedAtAsc(u.getSlug()));
        dto.put("scorecards", scorecardRepo.findByCandidateSlugOrderByCreatedAtDesc(u.getSlug()));
        return ResponseEntity.ok(dto);
    }

    @PostMapping("/candidates/{slug}/notes")
    public ResponseEntity<?> addNote(@PathVariable String slug, @RequestBody Map<String, String> body) {
        String content = body.getOrDefault("content", "").trim();
        if (content.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Note content cannot be empty."));
        }
        DossierNote note = new DossierNote();
        note.setCandidateSlug(slug);
        note.setAuthorName(body.getOrDefault("authorName", "Recruiting Lead"));
        note.setAuthorRole(body.getOrDefault("authorRole", "Hiring Team"));
        note.setContent(content);
        return ResponseEntity.status(HttpStatus.CREATED).body(noteRepo.save(note));
    }

    @GetMapping("/candidates/{slug}/scorecards")
    public List<EvaluationScorecard> listScorecards(@PathVariable String slug) {
        return scorecardRepo.findByCandidateSlugOrderByCreatedAtDesc(slug);
    }

    @PostMapping("/candidates/{slug}/scorecards")
    public ResponseEntity<EvaluationScorecard> createScorecard(@PathVariable String slug,
                                                               @RequestBody EvaluationScorecard req) {
        req.setId(null);
        req.setCandidateSlug(slug);
        if (req.getReviewerName() == null || req.getReviewerName().isBlank()) {
            req.setReviewerName("Jordan Vance");
        }
        if (req.getRecommendation() == null || req.getRecommendation().isBlank()) {
            req.setRecommendation("HIRE");
        }
        EvaluationScorecard saved = scorecardRepo.save(req);
        cacheService.evictPrefix("recruiter:");
        eventService.publish("scorecards", "Scorecard saved for " + slug + " (" + saved.getRecommendation() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PatchMapping("/candidates/{slug}/shortlist")
    public ResponseEntity<Map<String, Object>> toggleShortlist(@PathVariable String slug) {
        return userRepo.findBySlug(slug).map(u -> {
            u.setShortlisted(!u.isShortlisted());
            userRepo.save(u);
            cacheService.evictPrefix("recruiter:");
            eventService.publish("candidates", u.getFullName() + (u.isShortlisted() ? " shortlisted" : " unshortlisted"));
            return ResponseEntity.ok(toCandidateDto(u));
        }).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/shortlist-digest")
    public Map<String, Object> shortlistDigest() {
        List<Map<String, Object>> shortlisted = userRepo.findByRoleOrderByMatchScoreDesc("CANDIDATE").stream()
                .filter(u -> u != null && u.isShortlisted())
                .map(this::toCandidateDto)
                .toList();
        return Map.of(
                "clientWorkspace", "Acme Corp",
                "shortlistedCount", shortlisted.size(),
                "openRequisitions", jobRepo.count(),
                "scheduledInterviews", interviewRepo.count(),
                "shortlistedCandidates", shortlisted
        );
    }

    // 5. Interview Scheduling (Slots, Self-Scheduling, Timely Feedback)
    @GetMapping("/interviews")
    public List<InterviewSchedule> listInterviews() {
        return interviewRepo.findAllByOrderByCreatedAtDesc();
    }

    @PostMapping("/interviews")
    public ResponseEntity<InterviewSchedule> scheduleInterview(@RequestBody InterviewSchedule req) {
        req.setId(null);
        if (req.getStatus() == null || req.getStatus().isBlank()) {
            req.setStatus("SCHEDULED");
        }
        InterviewSchedule saved = interviewRepo.save(req);
        cacheService.evictPrefix("recruiter:");
        eventService.publish("interviews", "Interview scheduled: " + saved.getCandidateName());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PatchMapping("/interviews/{id}")
    public ResponseEntity<InterviewSchedule> updateInterview(@PathVariable @NonNull Long id,
                                                             @RequestBody Map<String, String> body) {
        return interviewRepo.findById(Objects.requireNonNull(id)).map(iv -> {
            if (body.containsKey("status")) iv.setStatus(body.get("status").toUpperCase());
            if (body.containsKey("scheduledDate")) iv.setScheduledDate(body.get("scheduledDate"));
            if (body.containsKey("scheduledTime")) iv.setScheduledTime(body.get("scheduledTime"));
            if (body.containsKey("notes")) iv.setNotes(body.get("notes"));
            InterviewSchedule saved = interviewRepo.save(Objects.requireNonNull(iv));
            cacheService.evictPrefix("recruiter:");
            eventService.publish("interviews", "Interview updated: " + saved.getCandidateName() + " → " + saved.getStatus());
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    // 6. Client Portal (Submit Shortlists & Collect Client Feedback)
    @GetMapping("/client-portal")
    public List<ClientSubmission> listClientSubmissions() {
        return clientSubRepo.findAllByOrderByUpdatedAtDesc();
    }

    @PostMapping("/client-portal/submit")
    public ResponseEntity<?> submitToClient(@RequestBody Map<String, String> body) {
        String clientName = body.getOrDefault("clientName", "Acme Corp").trim();
        String jobTitle = body.getOrDefault("jobTitle", "Staff Founding Engineer").trim();
        String candidateSlug = body.getOrDefault("candidateSlug", "").trim();

        if (candidateSlug.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "candidateSlug is required."));
        }
        if (clientSubRepo.findByClientNameIgnoreCaseAndCandidateSlug(clientName, candidateSlug).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("error", "Candidate already submitted to " + clientName + " (prior-submission guard)."));
        }

        UserAccount cand = userRepo.findBySlug(candidateSlug).orElse(null);
        ClientSubmission sub = new ClientSubmission();
        sub.setClientName(clientName);
        sub.setJobTitle(jobTitle);
        sub.setCandidateSlug(candidateSlug);
        sub.setCandidateName(cand != null ? cand.getFullName() : candidateSlug);
        sub.setMatchScore(cand != null && cand.getMatchScore() != null ? cand.getMatchScore() : 90);
        sub.setStatus("SUBMITTED");
        sub.setClientFeedback("Awaiting hiring manager review");
        ClientSubmission saved = clientSubRepo.save(sub);
        cacheService.evictPrefix("recruiter:");
        eventService.publish("client-portal", "Submitted " + saved.getCandidateName() + " to " + saved.getClientName());
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PatchMapping("/client-portal/{id}/feedback")
    public ResponseEntity<ClientSubmission> recordClientFeedback(@PathVariable @NonNull Long id,
                                                                 @RequestBody Map<String, String> body) {
        return clientSubRepo.findById(Objects.requireNonNull(id)).map(sub -> {
            if (body.containsKey("status")) sub.setStatus(body.get("status").toUpperCase());
            if (body.containsKey("clientFeedback")) sub.setClientFeedback(body.get("clientFeedback"));
            sub.setUpdatedAt(Instant.now());
            ClientSubmission saved = clientSubRepo.save(sub);
            cacheService.evictPrefix("recruiter:");
            eventService.publish("client-portal", "Client feedback: " + saved.getCandidateName() + " → " + saved.getStatus());
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    // 7. Reports & Analytics (5s TTL cached)
    @GetMapping("/analytics")
    public Map<String, Object> analyticsReport() {
        return cacheService.getOrCompute("recruiter:analytics", 5_000L, () -> {
            List<ApplicationRecord> apps = appRepo.findAllByOrderByUpdatedAtDesc();
            List<UserAccount> candidates = userRepo.findByRoleOrderByMatchScoreDesc("CANDIDATE");
            List<EvaluationScorecard> scorecards = scorecardRepo.findAll();
            List<InterviewSchedule> interviews = interviewRepo.findAllByOrderByCreatedAtDesc();
            List<ClientSubmission> submissions = clientSubRepo.findAllByOrderByUpdatedAtDesc();

            Map<String, Long> pipelineByStage = new LinkedHashMap<>();
            for (String stage : List.of("APPLIED", "UNDER_REVIEW", "INTERVIEW", "OFFER", "ARCHIVED")) {
                pipelineByStage.put(stage, apps.stream().filter(a -> stage.equalsIgnoreCase(a.getStage())).count());
            }

            Map<String, Long> sourceBreakdown = new LinkedHashMap<>();
            Map<String, Long> poolBreakdown = new LinkedHashMap<>();
            for (UserAccount c : candidates) {
                String src = (c.getSource() == null || c.getSource().isBlank()) ? "New Gen Job Hub Network" : c.getSource();
                sourceBreakdown.put(src, sourceBreakdown.getOrDefault(src, 0L) + 1);
                String pool = (c.getTalentPool() == null || c.getTalentPool().isBlank()) ? "Core Engineering" : c.getTalentPool();
                poolBreakdown.put(pool, poolBreakdown.getOrDefault(pool, 0L) + 1);
            }

            double avgTech = scorecards.stream().mapToInt(s -> s.getTechnicalScore() != null ? s.getTechnicalScore() : 0).average().orElse(0.0);
            long strongHires = scorecards.stream().filter(s -> "STRONG_HIRE".equalsIgnoreCase(s.getRecommendation()) || "HIRE".equalsIgnoreCase(s.getRecommendation())).count();
            long completedInterviews = interviews.stream().filter(i -> "COMPLETED".equalsIgnoreCase(i.getStatus())).count();
            long clientApproved = submissions.stream().filter(s -> "CLIENT_APPROVED".equalsIgnoreCase(s.getStatus()) || "INTERVIEW_REQUESTED".equalsIgnoreCase(s.getStatus())).count();

            Map<String, Object> teamReport = new LinkedHashMap<>();
            teamReport.put("scorecardsSubmitted", scorecards.size());
            teamReport.put("avgTechnicalScore", Math.round(avgTech * 10.0) / 10.0);
            teamReport.put("positiveRecommendations", strongHires);
            teamReport.put("scheduledInterviews", interviews.size());
            teamReport.put("completedInterviews", completedInterviews);
            teamReport.put("clientSubmissions", submissions.size());
            teamReport.put("clientApproved", clientApproved);

            Map<String, Object> report = new LinkedHashMap<>();
            report.put("totalCandidates", candidates.size());
            report.put("totalApplications", apps.size());
            report.put("openJobs", jobRepo.count());
            report.put("pipelineByStage", pipelineByStage);
            report.put("sourceBreakdown", sourceBreakdown);
            report.put("poolBreakdown", poolBreakdown);
            report.put("teamReport", teamReport);
            return report;
        });
    }

    private Map<String, Object> toCandidateDto(UserAccount u) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("slug", u.getSlug());
        m.put("fullName", u.getFullName());
        m.put("email", u.getEmail());
        m.put("title", u.getTitle());
        m.put("location", u.getLocation());
        m.put("summary", u.getSummary());
        m.put("skills", u.getSkills());
        m.put("matchScore", u.getMatchScore());
        m.put("experienceYears", u.getExperienceYears());
        m.put("talentPool", u.getTalentPool());
        m.put("source", u.getSource());
        m.put("shortlisted", u.isShortlisted());
        return m;
    }

    private int parseIntSafe(Object val, int fallback) {
        if (val == null) return fallback;
        try {
            return Integer.parseInt(String.valueOf(val).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }

    private boolean contains(String field, String needle) {
        return field != null && field.toLowerCase().contains(needle);
    }
}
