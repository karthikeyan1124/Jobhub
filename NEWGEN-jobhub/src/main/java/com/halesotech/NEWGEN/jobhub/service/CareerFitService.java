package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.CareerFitReportDto;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.StudentProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CareerFitService {

    private final JobRepository jobRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final UserRepository userRepository;

    public CareerFitReportDto evaluateJob(Long jobId, String overrideQualification, String overrideSkills,
                                          String overrideLocation, Integer overrideExperienceYears) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));

        StudentProfile profile = resolveCurrentProfile();
        String candQual = firstNonBlank(overrideQualification, profile != null ? firstNonBlank(profile.getQualification(), profile.getEducation()) : null);
        String candSkills = firstNonBlank(overrideSkills, profile != null ? profile.getSkills() : null);
        String candLocation = firstNonBlank(overrideLocation, profile != null ? firstNonBlank(profile.getPreferredLocations(), profile.getCity()) : null);
        Integer candExp = overrideExperienceYears != null ? overrideExperienceYears
                : (profile != null ? (profile.getExperienceYears() != null ? profile.getExperienceYears() : parseYears(profile.getExperience())) : null);

        return computeFit(job, candQual, candSkills, candLocation, candExp);
    }

    public List<CareerFitReportDto> getRecommendations(int limit) {
        StudentProfile profile = resolveCurrentProfile();
        String qual = profile != null ? firstNonBlank(profile.getQualification(), profile.getEducation()) : null;
        String skills = profile != null ? profile.getSkills() : null;
        String loc = profile != null ? firstNonBlank(profile.getPreferredLocations(), profile.getCity()) : null;
        Integer exp = profile != null ? (profile.getExperienceYears() != null ? profile.getExperienceYears() : parseYears(profile.getExperience())) : 0;

        return jobRepository.findByIsActiveTrueAndIsApprovedTrueOrderByCreatedAtDesc().stream()
                .filter(j -> !j.isExpired())
                .map(j -> computeFit(j, qual, skills, loc, exp))
                .sorted(Comparator.comparingInt(CareerFitReportDto::getOverallScore).reversed())
                .limit(Math.max(1, Math.min(limit, 25)))
                .collect(Collectors.toList());
    }

    private CareerFitReportDto computeFit(Job job, String candQual, String candSkills, String candLoc, Integer candExp) {
        List<String> strengths = new ArrayList<>();
        List<String> missingSkills = new ArrayList<>();
        List<String> matchedSkills = new ArrayList<>();
        List<String> improvements = new ArrayList<>();

        // 1. Qualification (25%)
        int qualScore = 50;
        String jobQual = safe(job.getQualification());
        if (jobQual.isBlank() || containsIgnoreCase(jobQual, "any graduate") || containsIgnoreCase(jobQual, "any degree")) {
            qualScore = 95;
            strengths.add("Open degree eligibility (" + (jobQual.isBlank() ? "Graduate" : jobQual) + ").");
        } else if (candQual == null || candQual.isBlank()) {
            qualScore = 40;
            improvements.add("Add your degree/qualification (" + jobQual + " preferred) to profile.");
        } else if (tokensOverlap(candQual, jobQual)) {
            qualScore = 100;
            strengths.add("Qualification matches (" + candQual + " aligns with " + jobQual + ").");
        } else {
            qualScore = 35;
            improvements.add("Job prefers " + jobQual + "; highlight relevant coursework or certifications.");
        }

        // 2. Skills (45%)
        List<String> reqSkills = parseSkillList(job.getSkillsRequired());
        List<String> userSkills = parseSkillList(candSkills);
        int skillsScore;
        if (reqSkills.isEmpty()) {
            skillsScore = userSkills.isEmpty() ? 60 : 85;
        } else if (userSkills.isEmpty()) {
            skillsScore = 25;
            missingSkills.addAll(reqSkills);
            improvements.add("Add verified skills to unlock accurate Skill Match (" + String.join(", ", reqSkills) + ").");
        } else {
            for (String req : reqSkills) {
                boolean has = userSkills.stream().anyMatch(u -> containsIgnoreCase(u, req) || containsIgnoreCase(req, u));
                if (has) {
                    matchedSkills.add(req);
                } else {
                    missingSkills.add(req);
                }
            }
            skillsScore = (int) Math.round((matchedSkills.size() * 100.0) / reqSkills.size());
            if (!matchedSkills.isEmpty()) {
                strengths.add("Matched skills: " + String.join(", ", matchedSkills) + ".");
            }
            if (!missingSkills.isEmpty()) {
                improvements.add("Learn before applying: " + String.join(", ", missingSkills) + ".");
            }
        }

        // 3. Experience (15%)
        int expScore = 75;
        int minExp = job.getExperienceMinYears() != null ? job.getExperienceMinYears() : parseYears(job.getExperienceRequired());
        int userExp = candExp != null ? candExp : 0;
        if (minExp <= 0 || userExp >= minExp) {
            expScore = 100;
            strengths.add(minExp == 0 ? "Fresher-friendly role fits your experience level." : "Meets minimum " + minExp + " yrs experience.");
        } else if (userExp + 1 >= minExp) {
            expScore = 65;
            improvements.add("Close to experience threshold (" + minExp + " yrs required); showcase projects/internships.");
        } else {
            expScore = 30;
            improvements.add("Role asks for " + minExp + "+ yrs experience — consider junior/fresher roles alongside upskilling.");
        }

        // 4. Location & Work Mode (15%)
        int locScore = 70;
        if (containsIgnoreCase(job.getWorkMode(), "Remote")) {
            locScore = 100;
            strengths.add("Remote / Work-from-home role accessible from any Indian city.");
        } else if (candLoc != null && !candLoc.isBlank() && tokensOverlap(candLoc, safe(job.getLocation()))) {
            locScore = 100;
            strengths.add("Location preference matches (" + job.getLocation() + ").");
        } else if (candLoc != null && !candLoc.isBlank()) {
            locScore = 45;
            improvements.add("Location is " + job.getLocation() + " (" + safe(job.getWorkMode()) + "); verify relocation feasibility.");
        }

        int overall = (int) Math.round(qualScore * 0.25 + skillsScore * 0.45 + expScore * 0.15 + locScore * 0.15);
        String label = overall >= 80 ? "Strong Fit"
                : overall >= 60 ? "Good Fit"
                : overall >= 40 ? "Upskill Recommended"
                : "Stretch Role";

        Map<String, Object> breakdown = new LinkedHashMap<>();
        breakdown.put("qualificationMatch", qualScore + "%");
        breakdown.put("skillsMatch", skillsScore + "% (" + matchedSkills.size() + "/" + Math.max(reqSkills.size(), 1) + ")");
        breakdown.put("experienceMatch", expScore + "%");
        breakdown.put("locationMatch", locScore + "%");

        return CareerFitReportDto.builder()
                .jobId(job.getId())
                .jobTitle(job.getTitle())
                .companyName(firstNonBlank(job.getCompanyName(), job.getEmployer() != null ? job.getEmployer().getFullName() : "Verified Employer"))
                .overallScore(overall)
                .fitLabel(label)
                .qualificationScore(qualScore)
                .skillsScore(skillsScore)
                .experienceScore(expScore)
                .locationScore(locScore)
                .matchedSkills(matchedSkills)
                .missingSkills(missingSkills)
                .strengths(strengths)
                .skillsToImprove(missingSkills)
                .recommendedImprovements(improvements)
                .breakdown(breakdown)
                .build();
    }

    private StudentProfile resolveCurrentProfile() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName())
                .flatMap(studentProfileRepository::findByUser)
                .orElse(null);
    }

    private List<String> parseSkillList(String csv) {
        if (csv == null || csv.isBlank()) return List.of();
        return Arrays.stream(csv.split("[,;/]"))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .collect(Collectors.toList());
    }

    private int parseYears(String raw) {
        if (raw == null || raw.isBlank()) return 0;
        String lower = raw.toLowerCase(Locale.ROOT);
        if (lower.contains("fresher") || lower.contains("0")) return 0;
        for (char c : lower.toCharArray()) {
            if (Character.isDigit(c)) return Character.getNumericValue(c);
        }
        return 0;
    }

    private boolean tokensOverlap(String a, String b) {
        String[] ta = a.toLowerCase(Locale.ROOT).split("[,\\s/]+");
        String lowerB = b.toLowerCase(Locale.ROOT);
        for (String t : ta) {
            if (t.length() >= 2 && lowerB.contains(t)) return true;
        }
        return false;
    }

    private boolean containsIgnoreCase(String s, String sub) {
        return s != null && sub != null && s.toLowerCase(Locale.ROOT).contains(sub.toLowerCase(Locale.ROOT));
    }

    private String firstNonBlank(String a, String b) {
        if (a != null && !a.isBlank()) return a.trim();
        if (b != null && !b.isBlank()) return b.trim();
        return null;
    }

    private String safe(String s) {
        return s == null ? "" : s;
    }
}
