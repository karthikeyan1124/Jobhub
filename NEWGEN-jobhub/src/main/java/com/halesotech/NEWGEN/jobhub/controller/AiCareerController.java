package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import com.halesotech.NEWGEN.jobhub.service.AiCareerService;
import com.halesotech.NEWGEN.jobhub.service.SubscriptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiCareerController {

    private final AiCareerService aiCareerService;
    private final SubscriptionService subscriptionService;
    private final UserRepository userRepository;

    @PostMapping("/resume-analyze")
    public ResponseEntity<Map<String, Object>> analyzeResume(@RequestBody Map<String, String> body) {
        User current = resolveUser();
        boolean pro = subscriptionService.hasActiveEntitlement(current, "RESUME_PRO_29");
        return ResponseEntity.ok(aiCareerService.analyzeResume(body.get("resumeText"), body.get("targetRole"), pro));
    }

    @PostMapping("/interview-prep")
    public ResponseEntity<Map<String, Object>> interviewPrep(@RequestBody Map<String, String> body) {
        User current = resolveUser();
        boolean pro = subscriptionService.hasActiveEntitlement(current, "INTERVIEW_PACK_39");
        return ResponseEntity.ok(aiCareerService.generateInterviewPrep(body.get("role"), body.get("skills"), pro));
    }

    @PostMapping("/jd-explain")
    public ResponseEntity<Map<String, Object>> explainJd(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(aiCareerService.explainJobDescription(body.get("title"), body.get("description"), body.get("skills")));
    }

    @PostMapping("/roadmap")
    public ResponseEntity<Map<String, Object>> buildRoadmap(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(aiCareerService.buildCareerRoadmap(body.get("targetRole"), body.get("qualification"), body.get("missingSkills")));
    }

    @PostMapping("/chat")
    public ResponseEntity<Map<String, Object>> chat(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(aiCareerService.chatAssistant(body.get("prompt")));
    }

    private User resolveUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getName())) return null;
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }
}
