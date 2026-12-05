package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.*;
import com.halesotech.NEWGEN.jobhub.repository.*;
import com.halesotech.NEWGEN.jobhub.service.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/employer")
@RequiredArgsConstructor
public class EmployerRecruitmentController {

    private final UserRepository userRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final JobRepository jobRepository;
    private final JobApplicationRepository applicationRepository;
    private final InterviewRepository interviewRepository;
    private final NotificationService notificationService;

    private User getCurrentEmployer() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Authenticated employer not found."));
    }

    @GetMapping("/candidates")
    public ResponseEntity<Map<String, Object>> searchCandidates(
            @RequestParam(required = false) String skills,
            @RequestParam(required = false) String qualification,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String experience,
            @RequestParam(required = false) String targetRole,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "9") int size
    ) {
        List<StudentProfile> allProfiles = studentProfileRepository.findAll();
        List<Map<String, Object>> filtered = new ArrayList<>();

        for (StudentProfile sp : allProfiles) {
            User u = sp.getUser();
            if (u == null || u.getRole() != Role.STUDENT || !u.isEnabled()) continue;

            if (skills != null && !skills.isBlank() && !containsIgnoreCase(sp.getSkills(), skills)) continue;
            if (qualification != null && !qualification.isBlank() && !containsIgnoreCase(sp.getQualification(), qualification)) continue;
            if (location != null && !location.isBlank() && !containsIgnoreCase(sp.getCity(), location)) continue;
            if (experience != null && !experience.isBlank() && !containsIgnoreCase(sp.getExperience(), experience)) continue;
            if (targetRole != null && !targetRole.isBlank() && !containsIgnoreCase(sp.getTargetRoles(), targetRole)) continue;

            int filled = 0;
            String[] checkVals = {sp.getMobileNumber(), sp.getCity(), sp.getQualification(), sp.getEducation(), sp.getSkills(), sp.getExperience(), sp.getTargetRoles()};
            for (String v : checkVals) {
                if (v != null && !v.isBlank()) filled++;
            }
            int completionPct = Math.round((filled * 100f) / checkVals.length);

            Map<String, Object> dto = new LinkedHashMap<>();
            dto.put("studentId", u.getId());
            dto.put("fullName", u.getFullName());
            dto.put("skills", sp.getSkills() != null ? sp.getSkills() : "");
            dto.put("qualification", sp.getQualification() != null ? sp.getQualification() : "");
            dto.put("experience", sp.getExperience() != null ? sp.getExperience() : "Fresher");
            dto.put("location", sp.getCity() != null ? sp.getCity() : "");
            dto.put("targetRoles", sp.getTargetRoles() != null ? sp.getTargetRoles() : "");
            dto.put("profileCompletion", completionPct);
            dto.put("hasResume", sp.getResumeUrl() != null && !sp.getResumeUrl().isBlank());
            dto.put("resumeUrl", sp.getResumeUrl() != null ? sp.getResumeUrl() : "");
            filtered.add(dto);
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(50, size));
        int start = Math.min(safePage * safeSize, filtered.size());
        int end = Math.min(start + safeSize, filtered.size());
        int totalPages = (int) Math.ceil((double) filtered.size() / safeSize);

        return ResponseEntity.ok(Map.of(
                "content", filtered.subList(start, end),
                "totalElements", filtered.size(),
                "totalPages", totalPages,
                "page", safePage
        ));
    }

    @PutMapping("/applications/{appId}/notes")
    @Transactional
    public ResponseEntity<Map<String, Object>> updateApplicationNotes(
            @PathVariable Long appId,
            @RequestBody Map<String, String> body
    ) {
        User employer = getCurrentEmployer();
        JobApplication app = applicationRepository.findById(appId)
                .orElseThrow(() -> new IllegalArgumentException("Application not found."));
        if (!app.getJob().getEmployer().getId().equals(employer.getId())) {
            throw new SecurityException("Unauthorized: cannot modify another employer's application.");
        }
        app.setEmployerNotes(body != null ? body.getOrDefault("notes", "") : "");
        applicationRepository.save(app);
        return ResponseEntity.ok(Map.of("id", app.getId(), "employerNotes", app.getEmployerNotes() != null ? app.getEmployerNotes() : ""));
    }

    @GetMapping("/interviews")
    public ResponseEntity<List<Map<String, Object>>> getMyInterviews() {
        User employer = getCurrentEmployer();
        List<Interview> list = interviewRepository.findByEmployerOrderByCreatedAtDesc(employer);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Interview iv : list) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", iv.getId());
            m.put("applicationId", iv.getApplication().getId());
            m.put("candidateName", iv.getCandidate().getFullName());
            m.put("candidateEmail", iv.getCandidate().getEmail());
            m.put("jobTitle", iv.getJob().getTitle());
            m.put("interviewDate", iv.getInterviewDate());
            m.put("interviewTime", iv.getInterviewTime());
            m.put("interviewMode", iv.getInterviewMode());
            m.put("meetingLink", iv.getMeetingLink());
            m.put("status", iv.getStatus());
            m.put("technicalRating", iv.getTechnicalRating());
            m.put("communicationRating", iv.getCommunicationRating());
            m.put("problemSolvingRating", iv.getProblemSolvingRating());
            m.put("overallRating", iv.getOverallRating());
            m.put("feedback", iv.getFeedback());
            m.put("recommendation", iv.getRecommendation());
            out.add(m);
        }
        return ResponseEntity.ok(out);
    }

    @PostMapping("/interviews")
    @Transactional
    public ResponseEntity<Map<String, Object>> scheduleInterview(@RequestBody Map<String, Object> body) {
        User employer = getCurrentEmployer();
        Long appId = body.get("applicationId") != null ? Long.valueOf(String.valueOf(body.get("applicationId"))) : null;
        String date = body.get("interviewDate") != null ? String.valueOf(body.get("interviewDate")).trim() : "";
        String time = body.get("interviewTime") != null ? String.valueOf(body.get("interviewTime")).trim() : "";
        String mode = body.get("interviewMode") != null ? String.valueOf(body.get("interviewMode")).trim() : "VIDEO";
        String link = body.get("meetingLink") != null ? String.valueOf(body.get("meetingLink")).trim() : "";

        if (appId == null || date.isBlank() || time.isBlank()) {
            throw new IllegalArgumentException("applicationId, interviewDate, and interviewTime are required.");
        }

        JobApplication app = applicationRepository.findById(appId)
                .orElseThrow(() -> new IllegalArgumentException("Application not found."));
        if (!app.getJob().getEmployer().getId().equals(employer.getId())) {
            throw new SecurityException("Unauthorized: cannot schedule interview for another employer's job.");
        }

        Interview saved = interviewRepository.save(Interview.builder()
                .application(app)
                .employer(employer)
                .candidate(app.getStudent())
                .job(app.getJob())
                .interviewDate(date)
                .interviewTime(time)
                .interviewMode(mode)
                .meetingLink(link)
                .status("SCHEDULED")
                .build());

        app.setStatus(JobApplication.ApplicationStatus.INTERVIEW);
        applicationRepository.save(app);

        notificationService.notifyUser(
                app.getStudent(),
                "Interview Scheduled: " + app.getJob().getTitle(),
                "Scheduled on " + date + " at " + time + " (" + mode + ").",
                "INTERVIEW",
                "/applications.html"
        );

        return ResponseEntity.ok(Map.of(
                "id", saved.getId(),
                "status", saved.getStatus(),
                "interviewDate", saved.getInterviewDate(),
                "interviewTime", saved.getInterviewTime()
        ));
    }

    @PutMapping("/interviews/{id}/scorecard")
    @Transactional
    public ResponseEntity<Map<String, Object>> submitScorecard(
            @PathVariable Long id,
            @RequestBody Map<String, Object> body
    ) {
        User employer = getCurrentEmployer();
        Interview iv = interviewRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Interview not found."));
        if (!iv.getEmployer().getId().equals(employer.getId()) && employer.getRole() != Role.ADMIN) {
            throw new SecurityException("Unauthorized: cannot submit scorecard for another employer's interview.");
        }

        iv.setTechnicalRating(toInt(body.get("technicalRating")));
        iv.setCommunicationRating(toInt(body.get("communicationRating")));
        iv.setProblemSolvingRating(toInt(body.get("problemSolvingRating")));
        iv.setOverallRating(toInt(body.get("overallRating")));
        iv.setFeedback(body.get("feedback") != null ? String.valueOf(body.get("feedback")) : "");
        iv.setRecommendation(body.get("recommendation") != null ? String.valueOf(body.get("recommendation")) : "HIRE");
        iv.setStatus("COMPLETED");
        interviewRepository.save(iv);

        return ResponseEntity.ok(Map.of(
                "id", iv.getId(),
                "status", iv.getStatus(),
                "overallRating", iv.getOverallRating() != null ? iv.getOverallRating() : 0,
                "recommendation", iv.getRecommendation()
        ));
    }

    @GetMapping("/analytics")
    public ResponseEntity<Map<String, Object>> getHiringAnalytics() {
        User employer = getCurrentEmployer();
        List<Job> myJobs = jobRepository.findByEmployer(employer);
        List<Interview> myInterviews = interviewRepository.findByEmployerOrderByCreatedAtDesc(employer);

        int totalApps = 0;
        int shortlisted = 0;
        int selected = 0;
        List<Map<String, Object>> jobStats = new ArrayList<>();

        for (Job j : myJobs) {
            List<JobApplication> apps = applicationRepository.findByJob(j);
            totalApps += apps.size();
            long sCount = apps.stream().filter(a -> a.getStatus() == JobApplication.ApplicationStatus.SHORTLISTED).count();
            long oCount = apps.stream().filter(a -> a.getStatus() == JobApplication.ApplicationStatus.OFFERED).count();
            shortlisted += (int) sCount;
            selected += (int) oCount;
            jobStats.add(Map.of(
                    "jobId", j.getId(),
                    "title", j.getTitle(),
                    "applications", apps.size(),
                    "shortlisted", sCount,
                    "selected", oCount
            ));
        }

        return ResponseEntity.ok(Map.of(
                "totalJobs", myJobs.size(),
                "totalApplications", totalApps,
                "shortlistedCandidates", shortlisted,
                "interviewsScheduled", myInterviews.size(),
                "selectedCandidates", selected,
                "jobBreakdown", jobStats
        ));
    }

    private boolean containsIgnoreCase(String source, String query) {
        return source != null && source.toLowerCase(Locale.ROOT).contains(query.trim().toLowerCase(Locale.ROOT));
    }

    private Integer toInt(Object val) {
        if (val == null) return null;
        try {
            return Integer.parseInt(String.valueOf(val));
        } catch (Exception e) {
            return null;
        }
    }
}
