package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.CareerFitReportDto;
import com.halesotech.NEWGEN.jobhub.service.CareerFitService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/careerfit")
@RequiredArgsConstructor
public class CareerFitController {

    private final CareerFitService careerFitService;

    @GetMapping("/{jobId}")
    public ResponseEntity<CareerFitReportDto> evaluateJob(
            @PathVariable Long jobId,
            @RequestParam(required = false) String qualification,
            @RequestParam(required = false) String skills,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) Integer experienceYears
    ) {
        return ResponseEntity.ok(careerFitService.evaluateJob(jobId, qualification, skills, location, experienceYears));
    }

    @GetMapping("/recommendations")
    public ResponseEntity<List<CareerFitReportDto>> getRecommendations(@RequestParam(defaultValue = "8") int limit) {
        return ResponseEntity.ok(careerFitService.getRecommendations(limit));
    }
}
