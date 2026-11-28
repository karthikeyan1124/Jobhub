package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserService userService;

    @GetMapping("/users")
    public ResponseEntity<List<User>> getAllUsers() {
        return ResponseEntity.ok(userService.getAllUsers());
    }

    @PutMapping("/users/{userId}/toggle-status")
    public ResponseEntity<String> toggleUserStatus(@PathVariable Long userId) {
        return ResponseEntity.ok(userService.toggleUserStatus(userId));
    }

    private final com.halesotech.NEWGEN.jobhub.service.JobService jobService;

    @PutMapping("/jobs/{jobId}/approve")
    public ResponseEntity<com.halesotech.NEWGEN.jobhub.entity.Job> approveJob(@PathVariable Long jobId) {
        return ResponseEntity.ok(jobService.approveJob(jobId));
    }
}