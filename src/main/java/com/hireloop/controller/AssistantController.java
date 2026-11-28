package com.hireloop.controller;

import com.hireloop.repository.ApplicationRecordRepository;
import com.hireloop.repository.JobListingRepository;
import com.hireloop.repository.UserAccountRepository;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/assistant")
public class AssistantController {

    private final JobListingRepository jobRepo;
    private final ApplicationRecordRepository appRepo;
    private final UserAccountRepository userRepo;

    public AssistantController(JobListingRepository jobRepo,
                               ApplicationRecordRepository appRepo,
                               UserAccountRepository userRepo) {
        this.jobRepo = jobRepo;
        this.appRepo = appRepo;
        this.userRepo = userRepo;
    }

    @PostMapping("/chat")
    public Map<String, Object> chat(@RequestBody Map<String, String> body) {
        String msg = body.getOrDefault("message", "").trim().toLowerCase();
        String reply;
        String suggestedHref = "jobs.html";
        String suggestedLabel = "Browse Jobs";

        if (msg.contains("cover") || msg.contains("letter")) {
            reply = "Use the AI Cover Letter Studio to draft a tailored letter from your master resume, portfolio, and job description in one click.";
            suggestedHref = "cover-letter.html";
            suggestedLabel = "Open Cover Letter Studio";
        } else if (msg.contains("resume") || msg.contains("ats") || msg.contains("cv")) {
            reply = "Your ATS Resume Studio supports live scoring, keyword optimization, and 4 ATS-friendly templates (Marigold, Celadon, Espresso, Graphite).";
            suggestedHref = "resume-builder.html";
            suggestedLabel = "Open Resume Builder";
        } else if (msg.contains("recruit") || msg.contains("hire") || msg.contains("ats") || msg.contains("shortlist")) {
            long cands = userRepo.findByRoleOrderByMatchScoreDesc("CANDIDATE").size();
            reply = "Recruit ATS currently tracks " + cands + " verified candidates, saved searches, CSV/resume parsing, interview slots, client portal feedback, and real-time analytics.";
            suggestedHref = "recruiter-home.html";
            suggestedLabel = "Open Recruit ATS";
        } else if (msg.contains("price") || msg.contains("free") || msg.contains("cost")) {
            reply = "New Gen Job Hub is 100% Free Forever for both students/job seekers and recruiting teams — unlimited resumes, ATS scans, and job postings.";
            suggestedHref = "pricing.html";
            suggestedLabel = "View Free Plan";
        } else if (msg.contains("app") || msg.contains("track")) {
            reply = "You have " + appRepo.count() + " tracked applications synced in real time across Applied, Under Review, Interview, and Offer stages.";
            suggestedHref = "applications.html";
            suggestedLabel = "Open Tracker";
        } else {
            reply = "There are " + jobRepo.count() + " open matched roles live right now. Ask me about Resume Builder, Cover Letters, Job Matching, Pricing, or Recruiter Tools!";
        }

        return Map.of(
                "reply", reply,
                "suggestedHref", suggestedHref,
                "suggestedLabel", suggestedLabel,
                "quickPrompts", List.of("Build ATS Resume", "Write Cover Letter", "Browse Matched Jobs", "Recruiter Tools")
        );
    }
}
