package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.StudentProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Slf4j
public class YouTubeLearningService {

    private static final int MAX_SKILLS_PER_REQUEST = 5;
    private static final int MAX_RESULTS_PER_LANGUAGE = 5;
    private static final long CACHE_TTL_SECONDS = 6 * 3600L;

    private static final Set<String> GENERIC_PLACEHOLDER_SKILLS = Set.of(
            "communication", "digital tools", "role-specific skills", "soft skills"
    );

    private static final Map<String, List<String>> SKILL_CATEGORIES = new LinkedHashMap<>();
    static {
        SKILL_CATEGORIES.put("Programming Languages", List.of("Java", "Python", "JavaScript", "TypeScript", "C++", "C#", "PHP", "Kotlin", "Swift"));
        SKILL_CATEGORIES.put("Frameworks & Libraries", List.of("Spring Boot", "Spring", "React", "Angular", "Vue", "Node.js", ".NET", "Laravel", "Flutter", "REST API", "GraphQL", "Microservices"));
        SKILL_CATEGORIES.put("Databases", List.of("MySQL", "PostgreSQL", "MongoDB", "SQL"));
        SKILL_CATEGORIES.put("Cloud & DevOps", List.of("Docker", "Kubernetes", "AWS", "Azure", "Git"));
        SKILL_CATEGORIES.put("Design Tools", List.of("Figma", "UI/UX", "HTML", "CSS", "Tailwind"));
        SKILL_CATEGORIES.put("Writing & Content Creation", List.of("Content Writing", "Copywriting", "Technical Writing", "Creative Writing", "Freelance Writing", "Writing", "Blogging", "Editing", "Proofreading"));
        SKILL_CATEGORIES.put("SEO & Digital Marketing", List.of("SEO", "Digital Marketing", "Social Media", "Research"));
        SKILL_CATEGORIES.put("Data Analysis", List.of("Data Analysis", "Excel", "Power BI", "Tableau", "Machine Learning"));
    }

    private static final Map<String, String> TARGETED_ENGLISH_QUERIES = Map.ofEntries(
            Map.entry("content writing", "Content writing full course English"),
            Map.entry("writing", "Professional writing skills tutorial"),
            Map.entry("freelance writing", "Freelance writing tutorial"),
            Map.entry("copywriting", "Copywriting full course tutorial"),
            Map.entry("seo", "SEO content writing tutorial"),
            Map.entry("proofreading", "Proofreading and editing course"),
            Map.entry("editing", "Proofreading and editing course"),
            Map.entry("digital marketing", "Digital marketing content strategy"),
            Map.entry("java", "Java programming full course"),
            Map.entry("spring boot", "Spring Boot REST API tutorial"),
            Map.entry("mysql", "MySQL database tutorial"),
            Map.entry("react", "React JS full course"),
            Map.entry("javascript", "JavaScript ES6 tutorial"),
            Map.entry("typescript", "TypeScript tutorial"),
            Map.entry("node.js", "Node.js backend tutorial")
    );

    private static final Map<String, String> FALLBACK_SKILL_ALIASES = Map.of(
            "mysql", "sql",
            "postgresql", "sql",
            "spring", "spring boot",
            "react js", "react",
            "reactjs", "react"
    );

    private static final List<FallbackVideo> FALLBACK_CATALOG = List.of(
            new FallbackVideo("eIrMbAQSU34", "Java Full Course for Beginners", "Programming with Mosh", "Java", "en"),
            new FallbackVideo("9SGDpanrc8U", "Spring Boot Tutorial | Full Course", "Amigoscode", "Spring Boot", "en"),
            new FallbackVideo("HXV3zeQKqGY", "SQL Tutorial - Full Database Course for Beginners", "freeCodeCamp.org", "SQL", "en"),
            new FallbackVideo("rfscVS0vtbw", "Learn Python - Full Course for Beginners [Tutorial]", "freeCodeCamp.org", "Python", "en"),
            new FallbackVideo("PkZNo7MFNFg", "Learn JavaScript - Full Course for Beginners", "freeCodeCamp.org", "JavaScript", "en"),
            new FallbackVideo("SqcY0GlETPk", "React Tutorial for Beginners", "Programming with Mosh", "React", "en"),
            new FallbackVideo("Vl0H-qTclOg", "Microsoft Excel Tutorial for Beginners - Full Course", "freeCodeCamp.org", "Excel", "en"),
            new FallbackVideo("ua-CiDNNj30", "Learn Data Science Tutorial - Full Course for Beginners", "freeCodeCamp.org", "Data Analysis", "en"),
            new FallbackVideo("c9Wg6Cb_YlU", "UI / UX Design Tutorial - Wireframe, Mockup & Design in Figma", "freeCodeCamp.org", "Figma", "en")
    );

    private final JobRepository jobRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final UserRepository userRepository;

    @Value("${youtube.api.key:}")
    private String youtubeApiKey;

    private final RestClient restClient = RestClient.create();
    private final Map<String, CachedResult> cache = new ConcurrentHashMap<>();

    private record CachedResult(List<Map<String, Object>> videos, Instant expiresAt, boolean fromApi) {}

    private record FallbackVideo(String videoId, String title, String channelTitle, String skill, String language) {}

    public Map<String, Object> getRecommendationsForJob(Long jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));

        List<String> extractedSkills = extractRequiredSkills(job);
        List<String> softSkills = new ArrayList<>();
        List<String> requiredSkills = new ArrayList<>();

        for (String skill : extractedSkills) {
            String norm = normalizeSkill(skill);
            if (GENERIC_PLACEHOLDER_SKILLS.contains(norm)) {
                if ("communication".equals(norm)) {
                    softSkills.add(skill);
                }
            } else {
                requiredSkills.add(skill);
            }
        }

        // Deduplicate Spring if Spring Boot is already present
        boolean hasSpringBoot = requiredSkills.stream().anyMatch(s -> "spring boot".equals(normalizeSkill(s)));
        if (hasSpringBoot) {
            requiredSkills.removeIf(s -> "spring".equals(normalizeSkill(s)));
        }

        // Prioritize skills dynamically: Job Title (+100) > skillsRequired (+50) > description (+10)
        String titleLower = Objects.toString(job.getTitle(), "").toLowerCase(Locale.ROOT);
        String skillsReqLower = Objects.toString(job.getSkillsRequired(), "").toLowerCase(Locale.ROOT);
        requiredSkills.sort((a, b) -> Integer.compare(
                scoreSkill(b, titleLower, skillsReqLower),
                scoreSkill(a, titleLower, skillsReqLower)
        ));

        User currentUser = resolveCurrentUser();
        Long studentId = currentUser != null ? currentUser.getId() : 0L;
        List<String> studentSkills = resolveStudentSkills(currentUser);
        Set<String> normalizedStudentSkills = new HashSet<>();
        for (String s : studentSkills) {
            normalizedStudentSkills.add(normalizeSkill(s));
        }

        List<String> matchingSkills = new ArrayList<>();
        List<String> missingSkills = new ArrayList<>();

        for (String req : requiredSkills) {
            if (normalizedStudentSkills.contains(normalizeSkill(req))) {
                matchingSkills.add(req);
            } else {
                missingSkills.add(req);
            }
        }

        List<String> targetSkills = !missingSkills.isEmpty() ? missingSkills : requiredSkills;
        if (targetSkills.size() > MAX_SKILLS_PER_REQUEST) {
            targetSkills = targetSkills.subList(0, MAX_SKILLS_PER_REQUEST);
        }

        Map<String, List<Map<String, Object>>> recommendationsBySkill = new LinkedHashMap<>();
        Map<String, List<String>> searchQueriesBySkill = new LinkedHashMap<>();
        Set<String> globalSeenVideoIds = new LinkedHashSet<>();
        boolean usedLiveApi = false;
        boolean usedCache = false;
        boolean quotaOrKeyFallback = youtubeApiKey == null || youtubeApiKey.isBlank();

        for (String skill : targetSkills) {
            List<Map<String, Object>> combined = new ArrayList<>();
            searchQueriesBySkill.put(skill, List.of(buildQuery(skill, "ta"), buildQuery(skill, "en")));

            // Priority 1: Tamil-language learning videos
            SearchOutcome tamilOutcome = searchVideosForSkill(job.getId(), studentId, skill, "ta");
            if (tamilOutcome.fromCache) {
                usedCache = true;
            } else if (tamilOutcome.fromApi) {
                usedLiveApi = true;
            } else if (tamilOutcome.fallbackTriggered) {
                quotaOrKeyFallback = true;
            }
            addUniqueVideos(combined, globalSeenVideoIds, tamilOutcome.videos);

            // Priority 2: English-language learning videos
            SearchOutcome englishOutcome = searchVideosForSkill(job.getId(), studentId, skill, "en");
            if (englishOutcome.fromCache) {
                usedCache = true;
            } else if (englishOutcome.fromApi) {
                usedLiveApi = true;
            } else if (englishOutcome.fallbackTriggered) {
                quotaOrKeyFallback = true;
            }
            addUniqueVideos(combined, globalSeenVideoIds, englishOutcome.videos);

            // Priority 3: Verified skill-matched fallback only (no unrelated defaults)
            if (combined.isEmpty()) {
                addUniqueVideos(combined, globalSeenVideoIds, buildFallbackVideos(skill));
            }

            recommendationsBySkill.put(skill, combined);
        }

        String source = usedLiveApi ? "YOUTUBE_API" : (usedCache ? "CACHE" : "CURATED_FALLBACK");
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("jobId", job.getId());
        response.put("jobTitle", job.getTitle());
        response.put("requiredSkills", requiredSkills);
        response.put("softSkills", softSkills);
        response.put("studentSkills", studentSkills);
        response.put("matchingSkills", matchingSkills);
        response.put("missingSkills", missingSkills);
        response.put("searchQueriesBySkill", searchQueriesBySkill);
        response.put("recommendationsBySkill", recommendationsBySkill);
        response.put("languagePriority", List.of("ta", "en"));
        response.put("source", source);
        response.put("fallbackActive", quotaOrKeyFallback && !usedLiveApi && !usedCache);
        return response;
    }

    private List<String> extractRequiredSkills(Job job) {
        Map<String, String> uniqueSkills = new LinkedHashMap<>();

        if (job.getSkillsRequired() != null && !job.getSkillsRequired().isBlank()) {
            for (String token : job.getSkillsRequired().split(",")) {
                String trimmed = token.trim();
                if (!trimmed.isBlank()) {
                    uniqueSkills.putIfAbsent(normalizeSkill(trimmed), trimmed);
                }
            }
        }

        String textToScan = (Objects.toString(job.getTitle(), "") + " " + Objects.toString(job.getDescription(), "")).trim();
        if (!textToScan.isBlank()) {
            for (List<String> keywords : SKILL_CATEGORIES.values()) {
                for (String keyword : keywords) {
                    Pattern pattern = Pattern.compile("(?i)(?:^|[^a-zA-Z0-9+#.])" + Pattern.quote(keyword) + "(?:$|[^a-zA-Z0-9+#.])");
                    if (pattern.matcher(textToScan).find()) {
                        uniqueSkills.putIfAbsent(normalizeSkill(keyword), keyword);
                    }
                }
            }
        }

        return new ArrayList<>(uniqueSkills.values());
    }

    private String buildQuery(String skill, String language) {
        String norm = normalizeSkill(skill);
        if ("ta".equals(language)) {
            return skill + " tutorial tamil";
        }
        return TARGETED_ENGLISH_QUERIES.getOrDefault(norm, skill + " tutorial");
    }

    private List<String> resolveStudentSkills(User currentUser) {
        if (currentUser == null) {
            return List.of();
        }
        Optional<StudentProfile> profileOpt = studentProfileRepository.findByUser(currentUser);
        if (profileOpt.isEmpty() || profileOpt.get().getSkills() == null || profileOpt.get().getSkills().isBlank()) {
            return List.of();
        }
        return Arrays.stream(profileOpt.get().getSkills().split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .distinct()
                .toList();
    }

    private User resolveCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    private int scoreSkill(String skill, String titleLower, String skillsReqLower) {
        String norm = normalizeSkill(skill);
        int score = 10;
        if (titleLower.contains(norm)) {
            score += 100;
        }
        if (skillsReqLower.contains(norm)) {
            score += 50;
        }
        return score;
    }

    private record SearchOutcome(List<Map<String, Object>> videos, boolean fromApi, boolean fromCache, boolean fallbackTriggered) {}

    private SearchOutcome searchVideosForSkill(Long jobId, Long studentId, String skill, String language) {
        String cacheKey = jobId + ":" + studentId + ":" + normalizeSkill(skill) + ":" + language;
        CachedResult cached = cache.get(cacheKey);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) {
            return new SearchOutcome(cached.videos(), cached.fromApi(), true, !cached.fromApi());
        }

        if (youtubeApiKey == null || youtubeApiKey.isBlank()) {
            return new SearchOutcome(List.of(), false, false, true);
        }

        try {
            String query = buildQuery(skill, language);
            String encodedQuery = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String url = "https://www.googleapis.com/youtube/v3/search"
                    + "?part=snippet"
                    + "&type=video"
                    + "&maxResults=" + MAX_RESULTS_PER_LANGUAGE
                    + "&videoEmbeddable=true"
                    + "&safeSearch=strict"
                    + "&regionCode=IN"
                    + "&relevanceLanguage=" + language
                    + "&q=" + encodedQuery
                    + "&key=" + youtubeApiKey;

            @SuppressWarnings("unchecked")
            Map<String, Object> body = restClient.get().uri(url).retrieve().body(Map.class);
            List<Map<String, Object>> parsed = parseYouTubeResponse(body, skill, language);
            cache.put(cacheKey, new CachedResult(parsed, Instant.now().plusSeconds(CACHE_TTL_SECONDS), true));
            return new SearchOutcome(parsed, true, false, false);
        } catch (Exception ex) {
            log.warn("YouTube API search failed for skill='{}', language='{}': {}", skill, language, ex.getMessage());
            return new SearchOutcome(List.of(), false, false, true);
        }
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> parseYouTubeResponse(Map<String, Object> body, String skill, String language) {
        if (body == null || !(body.get("items") instanceof List<?> items)) {
            return List.of();
        }
        List<Map<String, Object>> results = new ArrayList<>();
        for (Object itemObj : items) {
            if (!(itemObj instanceof Map<?, ?> item)) {
                continue;
            }
            Object idObj = item.get("id");
            Object snippetObj = item.get("snippet");
            if (!(idObj instanceof Map<?, ?> idMap) || !(snippetObj instanceof Map<?, ?> snippet)) {
                continue;
            }
            Object videoIdObj = idMap.get("videoId");
            if (!(videoIdObj instanceof String videoId) || videoId.isBlank()) {
                continue;
            }

            String thumbnailUrl = extractThumbnailUrl(snippet.get("thumbnails"));
            results.add(buildVideoMap(
                    videoId,
                    Objects.toString(snippet.get("title"), skill + " Tutorial"),
                    Objects.toString(snippet.get("channelTitle"), "YouTube"),
                    thumbnailUrl,
                    Objects.toString(snippet.get("description"), ""),
                    Objects.toString(snippet.get("publishedAt"), ""),
                    skill,
                    language
            ));
        }
        return results;
    }

    @SuppressWarnings("unchecked")
    private String extractThumbnailUrl(Object thumbnailsObj) {
        if (!(thumbnailsObj instanceof Map<?, ?> thumbnails)) {
            return "";
        }
        for (String key : List.of("high", "medium", "default")) {
            Object entry = thumbnails.get(key);
            if (entry instanceof Map<?, ?> entryMap && entryMap.get("url") instanceof String url) {
                return url;
            }
        }
        return "";
    }

    private List<Map<String, Object>> buildFallbackVideos(String skill) {
        String normalized = normalizeSkill(skill);
        String targetSkill = FALLBACK_SKILL_ALIASES.getOrDefault(normalized, normalized);
        List<Map<String, Object>> matches = new ArrayList<>();
        for (FallbackVideo fv : FALLBACK_CATALOG) {
            if (normalizeSkill(fv.skill()).equals(targetSkill)) {
                matches.add(buildVideoMap(
                        fv.videoId(),
                        fv.title(),
                        fv.channelTitle(),
                        "https://i.ytimg.com/vi/" + fv.videoId() + "/hqdefault.jpg",
                        "Curated learning resource for " + skill,
                        "",
                        skill,
                        fv.language()
                ));
            }
        }
        return matches;
    }

    private Map<String, Object> buildVideoMap(
            String videoId,
            String title,
            String channelTitle,
            String thumbnailUrl,
            String description,
            String publishedAt,
            String skill,
            String language
    ) {
        Map<String, Object> video = new LinkedHashMap<>();
        video.put("videoId", videoId);
        video.put("title", title);
        video.put("channelTitle", channelTitle);
        video.put("thumbnailUrl", thumbnailUrl);
        video.put("description", description);
        video.put("publishedAt", publishedAt);
        video.put("watchUrl", "https://www.youtube.com/watch?v=" + videoId);
        video.put("embedUrl", "https://www.youtube-nocookie.com/embed/" + videoId);
        video.put("skill", skill);
        video.put("language", language);
        return video;
    }

    private void addUniqueVideos(List<Map<String, Object>> target, Set<String> seenVideoIds, List<Map<String, Object>> candidates) {
        for (Map<String, Object> video : candidates) {
            String videoId = Objects.toString(video.get("videoId"), "");
            if (!videoId.isBlank() && seenVideoIds.add(videoId)) {
                target.add(video);
            }
        }
    }

    private String normalizeSkill(String skill) {
        return skill == null ? "" : skill.trim().toLowerCase(Locale.ROOT);
    }
}
