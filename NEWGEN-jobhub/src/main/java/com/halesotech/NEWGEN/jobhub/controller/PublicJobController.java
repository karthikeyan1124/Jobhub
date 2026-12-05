package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.service.JobService;
import com.halesotech.NEWGEN.jobhub.service.SmartJobSearchService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/public/jobs")
@RequiredArgsConstructor
public class PublicJobController {

    private final JobService jobService;
    private final SmartJobSearchService smartJobSearchService;

    @GetMapping
    public ResponseEntity<Page<Job>> listVerifiedJobs(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String qualification,
            @RequestParam(required = false) String workMode,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(smartJobSearchService.searchJobs(
                q, location, qualification, null, null, null,
                null, workMode, null, null, null, null, null, null,
                page, Math.min(Math.max(size, 1), 25)
        ));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Job> getVerifiedJob(@PathVariable Long id) {
        Job job = jobService.getJobById(id);
        if (!job.isActive() || !job.isApproved()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(job);
    }
}
