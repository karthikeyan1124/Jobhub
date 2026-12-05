package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.StudentProfileUpdateRequest;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.StudentProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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

    @Transactional
    public StudentProfile getMyProfile() {
        User user = getCurrentUser();
        return studentProfileRepository.findByUser(user)
                .orElseGet(() -> studentProfileRepository.save(StudentProfile.builder().user(user).build()));
    }

    @Transactional
    public StudentProfile updateMyProfile(StudentProfileUpdateRequest request) {
        User user = getCurrentUser();

        StudentProfile profile = studentProfileRepository.findByUser(user)
                .orElse(StudentProfile.builder().user(user).build());

        if (request.getMobileNumber() != null) profile.setMobileNumber(request.getMobileNumber());
        if (request.getCity() != null) profile.setCity(request.getCity());
        if (request.getEducation() != null) profile.setEducation(request.getEducation());
        if (request.getQualification() != null) profile.setQualification(request.getQualification());
        if (request.getSpecialization() != null) profile.setSpecialization(request.getSpecialization());
        if (request.getSkills() != null) profile.setSkills(request.getSkills());
        if (request.getExperience() != null) profile.setExperience(request.getExperience());
        if (request.getExperienceYears() != null) profile.setExperienceYears(request.getExperienceYears());
        if (request.getPreferredLocations() != null) profile.setPreferredLocations(request.getPreferredLocations());
        if (request.getExpectedSalary() != null) profile.setExpectedSalary(request.getExpectedSalary());
        if (request.getWorkModePreference() != null) profile.setWorkModePreference(request.getWorkModePreference());
        if (request.getTargetRoles() != null) profile.setTargetRoles(request.getTargetRoles());
        if (request.getResumeUrl() != null) profile.setResumeUrl(request.getResumeUrl());

        return studentProfileRepository.save(profile);
    }
}