package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.StudentProfileUpdateRequest;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.service.StudentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/student/profile")
@RequiredArgsConstructor
public class StudentController {

    private final StudentService studentService;

    @GetMapping
    public ResponseEntity<StudentProfile> getProfile() {
        return ResponseEntity.ok(studentService.getMyProfile());
    }

    @PutMapping
    public ResponseEntity<StudentProfile> updateProfile(@RequestBody StudentProfileUpdateRequest request) {
        return ResponseEntity.ok(studentService.updateMyProfile(request));
    }
}