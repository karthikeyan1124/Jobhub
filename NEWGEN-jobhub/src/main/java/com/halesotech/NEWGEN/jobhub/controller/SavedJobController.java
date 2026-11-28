package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.SavedJob;
import com.halesotech.NEWGEN.jobhub.service.SavedJobService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/saved-jobs")
@RequiredArgsConstructor
public class SavedJobController {

    private final SavedJobService savedJobService;

    @PostMapping("/job/{jobId}")
    public ResponseEntity<SavedJob> saveJob(@PathVariable Long jobId) {
        return ResponseEntity.ok(savedJobService.saveJob(jobId));
    }

    @GetMapping
    public ResponseEntity<List<SavedJob>> getMySavedJobs() {
        return ResponseEntity.ok(savedJobService.getMySavedJobs());
    }

    @DeleteMapping("/{savedJobId}")
    public ResponseEntity<String> removeSavedJob(@PathVariable Long savedJobId) {
        return ResponseEntity.ok(savedJobService.removeSavedJob(savedJobId));
    }
}