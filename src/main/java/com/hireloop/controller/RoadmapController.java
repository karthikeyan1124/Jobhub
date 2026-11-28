package com.hireloop.controller;

import com.hireloop.model.RoadmapMilestone;
import com.hireloop.repository.RoadmapMilestoneRepository;
import com.hireloop.service.AuthTokenService;
import org.springframework.http.ResponseEntity;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Objects;

@RestController
@RequestMapping("/api/roadmap")
public class RoadmapController {

    private final RoadmapMilestoneRepository roadmapRepo;
    private final AuthTokenService tokenService;

    public RoadmapController(RoadmapMilestoneRepository roadmapRepo, AuthTokenService tokenService) {
        this.roadmapRepo = roadmapRepo;
        this.tokenService = tokenService;
    }

    @GetMapping
    public List<RoadmapMilestone> list(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        List<RoadmapMilestone> items = roadmapRepo.findByUserEmailIgnoreCaseOrderBySortOrderAsc(email);
        if (items.isEmpty()) {
            items = roadmapRepo.findByUserEmailIgnoreCaseOrderBySortOrderAsc(AuthTokenService.DEFAULT_CANDIDATE_EMAIL);
        }
        return items;
    }

    @PatchMapping("/{id}")
    public ResponseEntity<RoadmapMilestone> update(@PathVariable @NonNull Long id, @RequestBody Map<String, Object> body) {
        return roadmapRepo.findById(Objects.requireNonNull(id)).map(item -> {
            if (body.get("status") != null) {
                item.setStatus(String.valueOf(body.get("status")).toUpperCase());
            }
            if (body.get("progressPercent") != null) {
                item.setProgressPercent(Integer.parseInt(String.valueOf(body.get("progressPercent"))));
            }
            return ResponseEntity.ok(roadmapRepo.save(Objects.requireNonNull(item)));
        }).orElse(ResponseEntity.notFound().build());
    }
}
