package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.EmployerProfileUpdateRequest;
import com.halesotech.NEWGEN.jobhub.entity.EmployerProfile;
import com.halesotech.NEWGEN.jobhub.service.EmployerService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/employer/profile")
@RequiredArgsConstructor
public class EmployerController {

    private final EmployerService employerService;

    @GetMapping
    public ResponseEntity<EmployerProfile> getProfile() {
        return ResponseEntity.ok(employerService.getMyProfile());
    }

    @PutMapping
    public ResponseEntity<EmployerProfile> updateProfile(@RequestBody EmployerProfileUpdateRequest request) {
        return ResponseEntity.ok(employerService.updateMyProfile(request));
    }
}