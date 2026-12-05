package com.halesotech.NEWGEN.jobhub.service;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;

@Service
@RequiredArgsConstructor
public class AiCareerService {

    @Value("${gemini.api.key:}")
    private String geminiApiKey;

    private final RestClient restClient = RestClient.create();

    public Map<String, Object> analyzeResume(String resumeText, String targetRole, boolean hasPremiumAccess) {
        String text = resumeText == null ? "" : resumeText.trim();
        String role = (targetRole == null || targetRole.isBlank()) ? "Software / Business Graduate" : targetRole.trim();

        int wordCount = text.isBlank() ? 0 : text.split("\\s+").length;
        boolean hasEmail = text.contains("@");
        boolean hasMetrics = text.matches(".*\\b\\d+%?\\b.*");
        boolean hasProjects = text.toLowerCase(Locale.ROOT).contains("project") || text.toLowerCase(Locale.ROOT).contains("intern");
        boolean hasSkillsSection = text.toLowerCase(Locale.ROOT).contains("skill") || text.toLowerCase(Locale.ROOT).contains("excel") || text.toLowerCase(Locale.ROOT).contains("java");

        int score = 35;
        if (wordCount >= 120) score += 20;
        if (hasEmail) score += 10;
        if (hasMetrics) score += 15;
        if (hasProjects) score += 10;
        if (hasSkillsSection) score += 10;
        score = Math.min(score, 96);

        List<String> strengths = new ArrayList<>();
        List<String> improvements = new ArrayList<>();
        if (wordCount >= 120) strengths.add("Healthy content length (" + wordCount + " words) for ATS parsing.");
        else improvements.add("Expand resume to 200-400 words covering education, projects, and tools.");

        if (hasMetrics) strengths.add("Contains measurable numbers/metrics that recruiters value.");
        else improvements.add("Add quantifiable impact (e.g., 'Reduced Excel reconciliation time by 25%').");

        if (hasProjects) strengths.add("Includes practical project or internship exposure.");
        else improvements.add("Add at least 2 academic, Tally/Excel, or GitHub projects tailored to " + role + ".");

        if (!hasSkillsSection) improvements.add("Add a crisp 'Core Skills' section with 6-10 ATS keywords.");

        String aiNotes = hasGeminiKey()
                ? callGemini("Give 3 crisp, practical ATS resume improvements for an Indian candidate applying for " + role + ". Resume snippet: " + truncate(text, 1200))
                : null;

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("targetRole", role);
        res.put("atsScore", score);
        res.put("wordCount", wordCount);
        res.put("strengths", strengths);
        res.put("improvements", improvements);
        res.put("rewrittenSummarySample", "Detail-oriented graduate targeting " + role + " roles with hands-on skills in structured problem solving, analytics, and clear stakeholder execution.");
        if (hasPremiumAccess) {
            res.put("premiumDeepRewrite", aiNotes != null ? aiNotes : "Premium ATS Checklist: (1) Mirror exact top 6 JD nouns in Headline + Skills; (2) Lead every bullet with Action Verb + Tool + Outcome; (3) Keep single-column layout without tables/icons.");
        } else {
            res.put("premiumNote", "Upgrade to Career Pro (₹99/mo) or ATS Audit (₹29) for deep line-by-line AI rewrites.");
        }
        return res;
    }

    public Map<String, Object> generateInterviewPrep(String role, String skills, boolean hasPremiumAccess) {
        String target = (role == null || role.isBlank()) ? "Fresher Graduate" : role.trim();
        String skillText = (skills == null || skills.isBlank()) ? "Communication, Excel, Problem Solving" : skills.trim();

        List<Map<String, String>> questions = List.of(
                Map.of("type", "HR", "question", "Tell me about yourself and why you chose " + target + ".", "tip", "Present -> Academic/Project highlight -> Why this company (60-90 seconds)."),
                Map.of("type", "Technical", "question", "Explain one project where you applied " + skillText + " to solve a real problem.", "tip", "Use STAR: Situation, Task, Action you took, Measurable Result."),
                Map.of("type", "Situational", "question", "How do you learn a missing skill quickly before a deadline?", "tip", "Describe breaking it into small tutorials, building a mini exercise, and validating output."),
                Map.of("type", "Role", "question", "What checks do you perform to avoid errors in your daily deliverables as a " + target + "?", "tip", "Mention checklists, peer/mentor review, and edge-case validation.")
        );

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("role", target);
        out.put("questions", questions);
        if (hasGeminiKey() && hasPremiumAccess) {
            out.put("aiMockCoach", callGemini("Generate 3 Indian fresher interview questions & concise model answers for " + target + " requiring " + skillText));
        }
        return out;
    }

    public Map<String, Object> explainJobDescription(String title, String description, String skills) {
        String jd = description == null ? "" : description;
        List<String> skillTokens = (skills == null || skills.isBlank())
                ? List.of("Core domain fundamentals", "Communication", "Documentation")
                : Arrays.stream(skills.split(",")).map(String::trim).filter(s -> !s.isBlank()).toList();
        boolean fresherFriendly = jd.toLowerCase(Locale.ROOT).contains("fresher") || jd.toLowerCase(Locale.ROOT).contains("0") || jd.toLowerCase(Locale.ROOT).contains("trainee");

        return Map.of(
                "title", title == null ? "Role Overview" : title,
                "fresherReadiness", fresherFriendly ? "High - Welcomes freshers or 0-1 yr applicants" : "Moderate - Review required years carefully",
                "mustHaveSkills", skillTokens,
                "plainEnglishSummary", "In plain words: This role focuses on delivering practical " + (title == null ? "team" : title) + " outcomes using " + String.join(", ", skillTokens) + ". Prepare 1 concrete project or internship story before applying.",
                "firstWeekFocus", List.of("Learn internal tools & workflows", "Shadow senior team tasks", "Complete 1 small deliverable cleanly")
        );
    }

    public Map<String, Object> buildCareerRoadmap(String targetRole, String currentQualification, String missingSkillsCsv) {
        String role = (targetRole == null || targetRole.isBlank()) ? "Junior Analyst / Associate" : targetRole;
        String qual = (currentQualification == null || currentQualification.isBlank()) ? "Graduate" : currentQualification;
        List<String> gaps = (missingSkillsCsv == null || missingSkillsCsv.isBlank())
                ? List.of("Core Tools", "Portfolio Project", "Mock Interviews")
                : Arrays.stream(missingSkillsCsv.split(",")).map(String::trim).filter(s -> !s.isBlank()).toList();

        List<Map<String, Object>> phases = List.of(
                Map.of("phase", "Weeks 1-2: Foundation", "focus", "Master basics for " + qual + " transition into " + role, "tasks", List.of("Complete beginner tutorials in " + gaps.get(0), "Practice 30 mins daily")),
                Map.of("phase", "Weeks 3-4: Applied Proof", "focus", "Build 1 verifiable portfolio/case study", "tasks", List.of("Create a real sample solving a common " + role + " problem", "Document it clearly on GitHub or PDF")),
                Map.of("phase", "Week 5: ATS Resume & LinkedIn", "focus", "Align keywords with Indian job descriptions", "tasks", List.of("Run Resume Analyzer", "Add quantified project bullets")),
                Map.of("phase", "Week 6: Apply & Mock Interviews", "focus", "Apply to high CareerFit (>70%) roles", "tasks", List.of("Use Learn Before You Apply before every application", "Complete 3 mock HR + technical rounds"))
        );

        return Map.of(
                "targetRole", role,
                "qualification", qual,
                "priorityGaps", gaps,
                "phases", phases
        );
    }

    public Map<String, Object> chatAssistant(String prompt) {
        String q = prompt == null ? "" : prompt.trim();
        if (hasGeminiKey()) {
            String reply = callGemini("You are NewGen Career Assistant for Indian students and freshers. Answer concisely and practically: " + truncate(q, 800));
            if (reply != null && !reply.isBlank()) {
                return Map.of("source", "GEMINI_BACKEND", "reply", reply);
            }
        }
        String lower = q.toLowerCase(Locale.ROOT);
        String reply;
        if (lower.contains("b.com") || lower.contains("accounting") || lower.contains("tally")) {
            reply = "For B.Com freshers, focus on Tally Prime, GST filing basics, Advanced Excel (VLOOKUP, Pivot Tables), and TDS fundamentals. Filter Smart Search for 'B.Com fresher' and aim for roles with 70%+ CareerFit.";
        } else if (lower.contains("resume") || lower.contains("ats")) {
            reply = "Keep your resume to 1 clean page, match exact skill keywords from the job card, include at least 2 projects or internships with measurable results, and run it through our ATS Resume Analyzer.";
        } else if (lower.contains("interview")) {
            reply = "Use the 'Learn Before You Apply' tab on any job card to watch targeted skill tutorials and HR/technical interview breakdowns right before clicking Apply Now.";
        } else {
            reply = "Start by updating your qualification, city, and top 5 skills on your Student Profile. Then use Smart Job Search (e.g., 'B.Com fresher jobs in Chennai' or 'Work-from-home without experience') and check your CareerFit score on each listing.";
        }
        return Map.of("source", "STRUCTURED_CAREER_COACH", "reply", reply);
    }

    @SuppressWarnings("unchecked")
    private String callGemini(String prompt) {
        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" + geminiApiKey;
            Map<String, Object> payload = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt))))
            );
            Map<String, Object> res = restClient.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(Map.class);
            if (res != null && res.get("candidates") instanceof List<?> cands && !cands.isEmpty()) {
                Map<?, ?> first = (Map<?, ?>) cands.get(0);
                Map<?, ?> content = (Map<?, ?>) first.get("content");
                if (content != null && content.get("parts") instanceof List<?> parts && !parts.isEmpty()) {
                    return String.valueOf(((Map<?, ?>) parts.get(0)).get("text"));
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private boolean hasGeminiKey() {
        return geminiApiKey != null && !geminiApiKey.isBlank();
    }

    private String truncate(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max);
    }
}
