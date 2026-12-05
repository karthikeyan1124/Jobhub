package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.LearningProgress;
import com.halesotech.NEWGEN.jobhub.service.LearningService;
import com.halesotech.NEWGEN.jobhub.service.YouTubeLearningService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/learning")
@RequiredArgsConstructor
public class LearningController {

    private final LearningService learningService;
    private final YouTubeLearningService youTubeLearningService;

    @GetMapping("/recommendations/job/{jobId}")
    public ResponseEntity<Map<String, Object>> getSkillRecommendations(@PathVariable Long jobId) {
        return ResponseEntity.ok(youTubeLearningService.getRecommendationsForJob(jobId));
    }

    @GetMapping("/job/{jobId}")
    public ResponseEntity<Map<String, Object>> getLearnBeforeApply(@PathVariable Long jobId) {
        return ResponseEntity.ok(learningService.getLearnBeforeApply(jobId));
    }

    @GetMapping("/videos")
    public ResponseEntity<Map<String, Object>> searchVideos(
            @RequestParam(required = false) String topic,
            @RequestParam(required = false) String category
    ) {
        return ResponseEntity.ok(learningService.searchLearningVideos(topic, category));
    }

    @GetMapping("/progress")
    public ResponseEntity<List<LearningProgress>> getMyProgress() {
        return ResponseEntity.ok(learningService.getMyProgress());
    }

    @PostMapping("/progress")
    public ResponseEntity<LearningProgress> saveProgress(@RequestBody Map<String, Object> body) {
        Long jobId = body.get("jobId") != null ? Long.valueOf(String.valueOf(body.get("jobId"))) : null;
        String skillName = String.valueOf(body.getOrDefault("skillName", "General"));
        String videoId = String.valueOf(body.get("videoId"));
        String videoTitle = String.valueOf(body.getOrDefault("videoTitle", "Video Lesson"));
        boolean completed = Boolean.parseBoolean(String.valueOf(body.getOrDefault("completed", "true")));
        return ResponseEntity.ok(learningService.markVideoProgress(jobId, skillName, videoId, videoTitle, completed));
    }
}
