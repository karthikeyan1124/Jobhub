package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.EmployerProfileUpdateRequest;
import com.halesotech.NEWGEN.jobhub.entity.EmployerProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.EmployerProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class EmployerService {

    private final EmployerProfileRepository employerProfileRepository;
    private final UserRepository userRepository;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    public EmployerProfile getMyProfile() {
        User user = getCurrentUser();
        return employerProfileRepository.findByUser(user)
                .orElseThrow(() -> new RuntimeException("Employer profile not found"));
    }

    public EmployerProfile updateMyProfile(EmployerProfileUpdateRequest request) {
        User user = getCurrentUser();

        EmployerProfile profile = employerProfileRepository.findByUser(user)
                .orElse(EmployerProfile.builder().user(user).build());

        profile.setCompanyName(request.getCompanyName());
        profile.setCompanyWebsite(request.getCompanyWebsite());
        profile.setCompanyLocation(request.getCompanyLocation());
        profile.setCompanyDescription(request.getCompanyDescription());

        return employerProfileRepository.save(profile);
    }
}