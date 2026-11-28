package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.StudentProfileUpdateRequest;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.StudentProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class StudentService {

    private final StudentProfileRepository studentProfileRepository;
    private final UserRepository userRepository;

    // Helper to get the currently logged-in user from the JWT token
    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    public StudentProfile getMyProfile() {
        User user = getCurrentUser();
        return studentProfileRepository.findByUser(user)
                .orElseThrow(() -> new RuntimeException("Student profile not found"));
    }

    public StudentProfile updateMyProfile(StudentProfileUpdateRequest request) {
        User user = getCurrentUser();

        StudentProfile profile = studentProfileRepository.findByUser(user)
                .orElse(StudentProfile.builder().user(user).build());

        profile.setMobileNumber(request.getMobileNumber());
        profile.setCity(request.getCity());
        profile.setEducation(request.getEducation());
        profile.setSkills(request.getSkills());
        profile.setExperience(request.getExperience());

        return studentProfileRepository.save(profile);
    }
}