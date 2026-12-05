package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SmartJobSearchService {

    private final JobRepository jobRepository;

    private static final List<String> KNOWN_CITIES = List.of(
            "chennai", "bengaluru", "bangalore", "hyderabad", "mumbai", "pune",
            "delhi", "ncr", "noida", "gurgaon", "gurugram", "kolkata",
            "ahmedabad", "coimbatore", "kochi", "jaipur", "indore", "madurai", "trichy"
    );

    private static final List<String> KNOWN_DEGREES = List.of(
            "b.com", "bcom", "m.com", "mcom", "bba", "mba", "bca", "mca",
            "b.tech", "btech", "b.e", "be", "b.sc", "bsc", "any graduate", "diploma", "12th"
    );

    public Map<String, Object> parseNaturalLanguageQuery(String rawQuery) {
        Map<String, Object> parsed = new LinkedHashMap<>();
        if (rawQuery == null || rawQuery.isBlank()) {
            return parsed;
        }
        String q = rawQuery.trim();
        String lower = q.toLowerCase(Locale.ROOT);
        String residual = lower;

        for (String city : KNOWN_CITIES) {
            if (lower.contains(city)) {
                String normalizedCity = city.equals("bangalore") ? "Bengaluru"
                        : city.equals("gurgaon") ? "Gurugram"
                        : Character.toUpperCase(city.charAt(0)) + city.substring(1);
                parsed.put("location", normalizedCity);
                residual = residual.replace(city, " ");
                break;
            }
        }

        for (String deg : KNOWN_DEGREES) {
            if (lower.contains(deg)) {
                String canonical = switch (deg) {
                    case "bcom", "b.com" -> "B.Com";
                    case "mcom", "m.com" -> "M.Com";
                    case "btech", "b.tech" -> "B.Tech";
                    case "bsc", "b.sc" -> "B.Sc";
                    case "be", "b.e" -> "B.E";
                    case "any graduate" -> "Any Graduate";
                    default -> deg.toUpperCase(Locale.ROOT);
                };
                parsed.put("qualification", canonical);
                residual = residual.replace(deg, " ");
                break;
            }
        }

        if (lower.contains("work from home") || lower.contains("work-from-home") || lower.contains("wfh") || lower.contains("remote")) {
            parsed.put("workMode", "Remote");
            residual = residual.replace("work from home", " ").replace("work-from-home", " ").replace("wfh", " ").replace("remote", " ");
        } else if (lower.contains("hybrid")) {
            parsed.put("workMode", "Hybrid");
            residual = residual.replace("hybrid", " ");
        } else if (lower.contains("office") || lower.contains("onsite")) {
            parsed.put("workMode", "Office");
            residual = residual.replace("onsite", " ").replace("office", " ");
        }

        if (lower.contains("fresher") || lower.contains("fresh graduate") || lower.contains("freshers")
                || lower.contains("without experience") || lower.contains("no experience") || lower.contains("entry level")) {
            parsed.put("experienceMax", 1);
            residual = residual.replace("without experience", " ").replace("no experience", " ")
                    .replace("fresh graduate", " ").replace("freshers", " ").replace("fresher", " ")
                    .replace("entry level", " ");
        }

        if (lower.contains("part-time") || lower.contains("part time") || lower.contains("college student")) {
            parsed.put("jobType", "Part-time");
            residual = residual.replace("part-time", " ").replace("part time", " ").replace("college students", " ").replace("college student", " ");
        }

        if (lower.contains("internship") || lower.contains("internships") || lower.contains("intern")) {
            parsed.put("internship", true);
            if (lower.contains("paid")) {
                parsed.put("salaryMin", 5000);
                residual = residual.replace("paid", " ");
            }
            residual = residual.replace("internships", " ").replace("internship", " ").replace("intern", " ");
        }

        Matcher salMatcher = Pattern.compile("(?:rs\\.?|inr|₹)?\\s*(\\d{1,3}(?:,\\d{2,3})+|\\d{4,6})\\s*(?:salary|pm|/month)?", Pattern.CASE_INSENSITIVE).matcher(q);
        if (salMatcher.find()) {
            try {
                int minSal = Integer.parseInt(salMatcher.group(1).replace(",", ""));
                if (minSal >= 1000) {
                    parsed.put("salaryMin", minSal);
                    residual = residual.replace(salMatcher.group(0).toLowerCase(Locale.ROOT), " ");
                }
            } catch (NumberFormatException ignored) {}
        }

        // Remove filler stopwords to obtain clean search terms
        String cleaned = residual
                .replaceAll("\\b(jobs|job|in|for|with|and|the|students|student|salary|above|under|per|month)\\b", " ")
                .replaceAll("[^a-z0-9+.# ]", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (!cleaned.isBlank()) {
            parsed.put("keyword", cleaned);
        }
        return parsed;
    }

    public Page<Job> searchJobs(
            String query,
            String location,
            String qualification,
            String specialization,
            String category,
            String skills,
            String employmentType,
            String workMode,
            Boolean internship,
            String company,
            Integer experienceMax,
            Integer salaryMin,
            Integer salaryMax,
            Integer postedWithinDays,
            int page,
            int size
    ) {
        Map<String, Object> nl = parseNaturalLanguageQuery(query);
        String effLocation = firstNonBlank(location, (String) nl.get("location"));
        String effQualification = firstNonBlank(qualification, (String) nl.get("qualification"));
        String effWorkMode = firstNonBlank(workMode, (String) nl.get("workMode"));
        String effJobType = (String) nl.get("jobType");
        Boolean effInternship = internship != null ? internship : (Boolean) nl.get("internship");
        Integer effExpMax = experienceMax != null ? experienceMax : (Integer) nl.get("experienceMax");
        Integer effSalaryMin = salaryMin != null ? salaryMin : (Integer) nl.get("salaryMin");
        String effKeyword = firstNonBlank((String) nl.get("keyword"),
                (effLocation == null && effQualification == null && effWorkMode == null && effJobType == null && effInternship == null && effSalaryMin == null) ? query : null);

        List<Job> candidates = jobRepository.findByIsActiveTrueAndIsApprovedTrueOrderByCreatedAtDesc();
        LocalDate today = LocalDate.now();

        List<Job> filtered = candidates.stream()
                .filter(j -> !j.isExpired() && (j.getApplicationDeadline() == null || !j.getApplicationDeadline().isBefore(today)))
                .filter(j -> matchesText(j, effKeyword))
                .filter(j -> matchesLocation(j, effLocation))
                .filter(j -> matchesContains(j.getQualification(), effQualification) || matchesContains(j.getDescription(), effQualification) || matchesContains(j.getTitle(), effQualification))
                .filter(j -> matchesContains(j.getSpecialization(), specialization) || matchesContains(j.getDescription(), specialization))
                .filter(j -> matchesContains(j.getCategory(), category))
                .filter(j -> matchesSkills(j, skills))
                .filter(j -> matchesEmploymentType(j, employmentType, effJobType))
                .filter(j -> matchesContains(j.getWorkMode(), effWorkMode))
                .filter(j -> effInternship == null || !effInternship || j.isInternship() || containsIgnoreCase(j.getJobType(), "intern") || containsIgnoreCase(j.getTitle(), "intern"))
                .filter(j -> matchesContains(resolveCompany(j), company))
                .filter(j -> effExpMax == null || j.getExperienceMinYears() == null || j.getExperienceMinYears() <= effExpMax)
                .filter(j -> effSalaryMin == null || resolveMaxSalary(j) == null || resolveMaxSalary(j) >= effSalaryMin)
                .filter(j -> salaryMax == null || resolveMinSalary(j) == null || resolveMinSalary(j) <= salaryMax)
                .filter(j -> postedWithinDays == null || j.getCreatedAt() == null || !j.getCreatedAt().isBefore(LocalDateTime.now().minusDays(postedWithinDays)))
                .collect(Collectors.toList());

        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        int start = Math.min(safePage * safeSize, filtered.size());
        int end = Math.min(start + safeSize, filtered.size());
        return new PageImpl<>(filtered.subList(start, end), PageRequest.of(safePage, safeSize), filtered.size());
    }

    public List<Map<String, Object>> getSalaryHistogram() {
        List<Job> jobs = jobRepository.findByIsActiveTrueAndIsApprovedTrueOrderByCreatedAtDesc();
        int[][] buckets = {
                {0, 15000}, {15000, 25000}, {25000, 35000}, {35000, 50000},
                {50000, 75000}, {75000, 100000}, {100000, 250000}
        };
        String[] labels = {"<₹15k", "₹15k-25k", "₹25k-35k", "₹35k-50k", "₹50k-75k", "₹75k-1L", "₹1L+"};
        List<Map<String, Object>> result = new ArrayList<>();
        for (int i = 0; i < buckets.length; i++) {
            int low = buckets[i][0];
            int high = buckets[i][1];
            long count = jobs.stream().filter(j -> {
                Integer s = resolveMinSalary(j) != null ? resolveMinSalary(j) : resolveMaxSalary(j);
                return s != null && s >= low && s < high;
            }).count();
            result.add(Map.of("label", labels[i], "min", low, "max", high, "count", count));
        }
        return result;
    }

    private boolean matchesText(Job j, String keyword) {
        if (keyword == null || keyword.isBlank()) return true;
        String[] tokens = keyword.toLowerCase(Locale.ROOT).split("\\s+");
        String corpus = String.join(" ",
                safe(j.getTitle()), safe(j.getDescription()), safe(j.getSkillsRequired()),
                safe(j.getCategory()), safe(j.getQualification()), safe(j.getSpecialization()),
                safe(resolveCompany(j))
        ).toLowerCase(Locale.ROOT);
        for (String t : tokens) {
            if (t.length() >= 2 && !corpus.contains(t)) {
                return false;
            }
        }
        return true;
    }

    private boolean matchesLocation(Job j, String location) {
        if (location == null || location.isBlank()) return true;
        if (location.equalsIgnoreCase("Remote") && containsIgnoreCase(j.getWorkMode(), "remote")) return true;
        return containsIgnoreCase(j.getLocation(), location)
                || (location.equalsIgnoreCase("Bengaluru") && containsIgnoreCase(j.getLocation(), "Bangalore"))
                || (location.equalsIgnoreCase("Gurugram") && containsIgnoreCase(j.getLocation(), "Gurgaon"));
    }

    private boolean matchesEmploymentType(Job j, String filterType, String nlType) {
        String target = firstNonBlank(filterType, nlType);
        if (target == null) return true;
        return containsIgnoreCase(j.getEmploymentType(), target) || containsIgnoreCase(j.getJobType(), target);
    }

    private boolean matchesSkills(Job j, String skillsParam) {
        if (skillsParam == null || skillsParam.isBlank()) return true;
        String[] list = skillsParam.split(",");
        String corpus = (safe(j.getSkillsRequired()) + " " + safe(j.getDescription()) + " " + safe(j.getTitle())).toLowerCase(Locale.ROOT);
        for (String s : list) {
            String trimmed = s.trim().toLowerCase(Locale.ROOT);
            if (!trimmed.isBlank() && corpus.contains(trimmed)) {
                return true;
            }
        }
        return false;
    }

    private boolean matchesContains(String field, String query) {
        if (query == null || query.isBlank()) return true;
        return containsIgnoreCase(field, query);
    }

    private boolean containsIgnoreCase(String source, String target) {
        return source != null && target != null && source.toLowerCase(Locale.ROOT).contains(target.toLowerCase(Locale.ROOT));
    }

    private Integer resolveMinSalary(Job j) {
        return j.getSalaryMin() != null ? j.getSalaryMin() : j.getSalaryMax();
    }

    private Integer resolveMaxSalary(Job j) {
        return j.getSalaryMax() != null ? j.getSalaryMax() : j.getSalaryMin();
    }

    private String resolveCompany(Job j) {
        if (j.getCompanyName() != null && !j.getCompanyName().isBlank()) return j.getCompanyName();
        return j.getEmployer() != null ? j.getEmployer().getFullName() : "";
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
