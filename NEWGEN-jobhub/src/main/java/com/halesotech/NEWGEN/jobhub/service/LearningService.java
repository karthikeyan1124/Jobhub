package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.LearningProgress;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobApplicationRepository;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.LearningProgressRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import com.halesotech.NEWGEN.jobhub.repository.VideoEntitlementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Service
@RequiredArgsConstructor
public class LearningService {

    private final JobRepository jobRepository;
    private final JobApplicationRepository jobApplicationRepository;
    private final CareerFitService careerFitService;
    private final LearningProgressRepository learningProgressRepository;
    private final UserRepository userRepository;
    private final VideoEntitlementRepository videoEntitlementRepository;

    @Value("${youtube.api.key:}")
    private String youtubeApiKey;

    private final RestClient restClient = RestClient.create();

    public record CuratedVideo(String videoId, String title, String channelTitle, String skill, String category) {}

    // Verified YouTube video IDs confirmed via live YouTube oEmbed checks
    private static final List<CuratedVideo> CURATED_CATALOG = List.of(
            new CuratedVideo("eIrMbAQSU34", "Java Full Course for Beginners", "Programming with Mosh", "Java", "tutorial"),
            new CuratedVideo("9SGDpanrc8U", "Spring Boot Tutorial | Full Course", "Amigoscode", "Spring Boot", "tutorial"),
            new CuratedVideo("HXV3zeQKqGY", "SQL Tutorial - Full Database Course for Beginners", "freeCodeCamp.org", "SQL", "tutorial"),
            new CuratedVideo("rfscVS0vtbw", "Learn Python - Full Course for Beginners [Tutorial]", "freeCodeCamp.org", "Python", "tutorial"),
            new CuratedVideo("PkZNo7MFNFg", "Learn JavaScript - Full Course for Beginners", "freeCodeCamp.org", "JavaScript", "tutorial"),
            new CuratedVideo("SqcY0GlETPk", "React Tutorial for Beginners", "Programming with Mosh", "React", "tutorial"),
            new CuratedVideo("Vl0H-qTclOg", "Microsoft Excel Tutorial for Beginners - Full Course", "freeCodeCamp.org", "Excel", "tutorial"),
            new CuratedVideo("ua-CiDNNj30", "Learn Data Science Tutorial - Full Course for Beginners", "freeCodeCamp.org", "Data Analysis", "tutorial"),
            new CuratedVideo("c9Wg6Cb_YlU", "UI / UX Design Tutorial - Wireframe, Mockup & Design in Figma", "freeCodeCamp.org", "Figma", "tutorial"),
            new CuratedVideo("0siE31sqz0Q", "Doing This (Almost) Guarantees You Get Hired In A Job Interview!", "Vinh Giang", "Communication & Interview", "interview"),
            new CuratedVideo("1qw5ITr3k9E", "Software Engineering Job Interview - Full Mock Interview", "freeCodeCamp.org", "Technical Interview", "interview")
    );

    public Map<String, Object> getLearnBeforeApply(Long jobId) {
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));
        var fit = careerFitService.evaluateJob(jobId, null, null, null, null);

        List<String> requiredSkills = job.getSkillsRequired() != null
                ? Arrays.stream(job.getSkillsRequired().split(",")).map(String::trim).filter(s -> !s.isBlank()).toList()
                : List.of("Communication", "Problem Solving");

        List<String> focusSkills = !fit.getMissingSkills().isEmpty() ? fit.getMissingSkills() : requiredSkills;
        List<Map<String, Object>> tutorialVideos = fetchVideosForTopics(focusSkills, "tutorial");
        List<Map<String, Object>> interviewVideos = fetchVideosForTopics(
                List.of(job.getTitle(), job.getCategory() != null ? job.getCategory() : "Interview"),
                "interview"
        );

        User currentUser = resolveCurrentUser();
        boolean hasApplied = currentUser != null && jobApplicationRepository.findByJobAndStudent(job, currentUser).isPresent();
        List<Map<String, Object>> gatedTutorials = new ArrayList<>();
        for (int i = 0; i < tutorialVideos.size(); i++) {
            Map<String, Object> v = new LinkedHashMap<>(tutorialVideos.get(i));
            String refId = job.getId() + ":video:" + (i + 1);
            boolean isFree = (i == 0);
            boolean unlocked = hasApplied && (isFree || videoEntitlementRepository.existsByUserAndVideoKey(currentUser, refId));
            v.put("slot", i + 1);
            v.put("free", isFree);
            v.put("applied", hasApplied);
            v.put("unlocked", unlocked);
            v.put("lockReason", !hasApplied ? "APPLY_REQUIRED" : (!unlocked ? "PAYMENT_REQUIRED" : "UNLOCKED"));
            v.put("priceInr", isFree ? 0 : 1);
            v.put("referenceId", refId);
            if (!unlocked) {
                v.put("videoId", null);
                v.put("embedUrl", null);
                v.put("watchUrl", null);
            }
            gatedTutorials.add(v);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("jobId", job.getId());
        out.put("jobTitle", job.getTitle());
        out.put("companyName", fit.getCompanyName());
        out.put("applied", hasApplied);
        out.put("applyUrl", job.getApplyUrl());
        out.put("requiredSkills", requiredSkills);
        out.put("missingSkills", fit.getMissingSkills());
        out.put("careerFitScore", fit.getOverallScore());
        out.put("sourceMode", hasYoutubeApiKey() ? "YOUTUBE_DATA_API_V3" : "CURATED_EDUCATIONAL_CATALOG");
        out.put("learnMissingSkills", gatedTutorials);
        out.put("prepareForInterview", interviewVideos);
        return out;
    }

    private User resolveCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    public Map<String, Object> searchLearningVideos(String topic, String category) {
        List<String> topics = (topic == null || topic.isBlank())
                ? List.of("Java", "Excel", "Accounting", "Interview")
                : Arrays.stream(topic.split(",")).map(String::trim).toList();
        List<Map<String, Object>> videos = fetchVideosForTopics(topics, category);
        return Map.of(
                "topic", topic == null ? "" : topic,
                "sourceMode", hasYoutubeApiKey() ? "YOUTUBE_DATA_API_V3" : "CURATED_EDUCATIONAL_CATALOG",
                "videos", videos
        );
    }

    public LearningProgress markVideoProgress(Long jobId, String skillName, String videoId, String videoTitle, boolean completed) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            throw new RuntimeException("Login required to save learning progress.");
        }
        User user = userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new RuntimeException("User not found"));

        LearningProgress progress = learningProgressRepository.findByUserAndVideoId(user, videoId)
                .orElse(LearningProgress.builder().user(user).videoId(videoId).build());
        progress.setJobId(jobId);
        progress.setSkillName(skillName);
        progress.setVideoTitle(videoTitle);
        progress.setCompleted(completed);
        return learningProgressRepository.save(progress);
    }

    public List<LearningProgress> getMyProgress() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) {
            return List.of();
        }
        return userRepository.findByEmail(auth.getName())
                .map(learningProgressRepository::findByUserOrderByUpdatedAtDesc)
                .orElse(List.of());
    }

    private List<Map<String, Object>> fetchVideosForTopics(List<String> topics, String mode) {
        if (hasYoutubeApiKey()) {
            List<Map<String, Object>> apiResults = fetchFromYoutubeApi(topics, mode);
            if (!apiResults.isEmpty()) return apiResults;
        }
        List<Map<String, Object>> matched = new ArrayList<>();
        Set<String> seenIds = new HashSet<>();
        for (CuratedVideo v : CURATED_CATALOG) {
            if (mode != null && !mode.isBlank() && !v.category().equalsIgnoreCase(mode)) continue;
            boolean relevance = topics.stream().anyMatch(t ->
                    v.skill().toLowerCase(Locale.ROOT).contains(t.toLowerCase(Locale.ROOT))
                            || t.toLowerCase(Locale.ROOT).contains(v.skill().toLowerCase(Locale.ROOT))
                            || v.title().toLowerCase(Locale.ROOT).contains(t.toLowerCase(Locale.ROOT))
            );
            if (relevance && seenIds.add(v.videoId())) {
                matched.add(toVideoMap(v.videoId(), v.title(), v.channelTitle(), v.skill(), v.category(), false));
            }
        }
        if (matched.isEmpty()) {
            for (CuratedVideo v : CURATED_CATALOG) {
                if (mode != null && !mode.isBlank() && !v.category().equalsIgnoreCase(mode)) continue;
                if (seenIds.add(v.videoId())) {
                    matched.add(toVideoMap(v.videoId(), v.title(), v.channelTitle(), v.skill(), v.category(), false));
                }
                if (matched.size() >= 3) break;
            }
        }
        return matched;
    }

    @SuppressWarnings("unchecked")
    private List<Map<String, Object>> fetchFromYoutubeApi(List<String> topics, String mode) {
        List<Map<String, Object>> list = new ArrayList<>();
        String querySuffix = "interview".equalsIgnoreCase(mode) ? " interview questions preparation" : " beginner tutorial";
        String queryText = (topics.isEmpty() ? "career skills" : String.join(" ", topics.subList(0, Math.min(2, topics.size())))) + querySuffix;
        try {
            String url = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=4&q="
                    + URLEncoder.encode(queryText, StandardCharsets.UTF_8)
                    + "&key=" + URLEncoder.encode(youtubeApiKey, StandardCharsets.UTF_8);
            Map<String, Object> body = restClient.get().uri(url).retrieve().body(Map.class);
            if (body != null && body.get("items") instanceof List<?> items) {
                for (Object itemObj : items) {
                    if (!(itemObj instanceof Map<?, ?> item)) continue;
                    Map<?, ?> idMap = (Map<?, ?>) item.get("id");
                    Map<?, ?> snippet = (Map<?, ?>) item.get("snippet");
                    if (idMap == null || snippet == null) continue;
                    String videoId = String.valueOf(idMap.get("videoId"));
                    String title = String.valueOf(snippet.get("title"));
                    String channel = String.valueOf(snippet.get("channelTitle"));
                    list.add(toVideoMap(videoId, title, channel, topics.isEmpty() ? "Career" : topics.get(0), mode, true));
                }
            }
        } catch (Exception ignored) {
            // Gracefully fall back to curated catalog when external API fails or quota is exceeded
        }
        return list;
    }

    private Map<String, Object> toVideoMap(String videoId, String title, String channel, String skill, String category, boolean liveApi) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("videoId", videoId);
        map.put("title", title);
        map.put("channelTitle", channel);
        map.put("skill", skill);
        map.put("category", category);
        map.put("thumbnailUrl", "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg");
        map.put("embedUrl", "https://www.youtube.com/embed/" + videoId + "?rel=0");
        map.put("watchUrl", "https://www.youtube.com/watch?v=" + videoId);
        map.put("verifiedSource", liveApi ? "YouTube Data API v3" : "Curated YouTube Educational Catalog");
        return map;
    }

    private boolean hasYoutubeApiKey() {
        return youtubeApiKey != null && !youtubeApiKey.isBlank();
    }
}
