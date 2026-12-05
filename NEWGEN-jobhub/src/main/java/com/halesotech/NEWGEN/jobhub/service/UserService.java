package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.AuthResponse;
import com.halesotech.NEWGEN.jobhub.dto.GoogleEmployerAuthRequest;
import com.halesotech.NEWGEN.jobhub.dto.LoginRequest;
import com.halesotech.NEWGEN.jobhub.dto.RegisterRequest;
import com.halesotech.NEWGEN.jobhub.entity.Company;
import com.halesotech.NEWGEN.jobhub.entity.EmployerProfile;
import com.halesotech.NEWGEN.jobhub.entity.Role;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.CompanyRepository;
import com.halesotech.NEWGEN.jobhub.repository.EmployerProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import com.halesotech.NEWGEN.jobhub.security.GoogleTokenVerifier;
import com.halesotech.NEWGEN.jobhub.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserService {

    private static final Set<String> FREE_PERSONAL_DOMAINS = Set.of(
            "gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com"
    );

    private final UserRepository userRepository;
    private final CompanyRepository companyRepository;
    private final EmployerProfileRepository employerProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final GoogleTokenVerifier googleTokenVerifier;

    @Transactional
    public AuthResponse registerUser(RegisterRequest request) {
        String email = request.getEmail() == null ? "" : request.getEmail().trim().toLowerCase();
        String fullName = request.getFullName() == null ? "" : request.getFullName().trim();
        String password = request.getPassword() == null ? "" : request.getPassword();

        if (email.isEmpty() || !email.contains("@") || password.length() < 4) {
            throw new IllegalArgumentException("Valid email and password (min 4 chars) are required.");
        }
        if (fullName.isEmpty()) {
            fullName = email.substring(0, email.indexOf('@'));
        }
        if (userRepository.existsByEmail(email)) {
            throw new IllegalStateException("Email is already registered in MySQL!");
        }

        // Prevent public ADMIN self-elevation; only STUDENT or HR allowed
        Role role = (request.getRole() == Role.HR) ? Role.HR : Role.STUDENT;
        String accountStatus = "ACTIVE";
        if (role == Role.HR) {
            String domain = extractDomain(email);
            if (FREE_PERSONAL_DOMAINS.contains(domain)) {
                throw new IllegalArgumentException("Personal email domains (" + domain + ") are not allowed for Employers. Please use your corporate Google Workspace email.");
            }
            accountStatus = "PENDING_VERIFICATION";
        }

        User user = User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(password))
                .role(role)
                .accountStatus(accountStatus)
                .build();

        User saved = userRepository.save(user);
        String verificationStatus = null;
        if (role == Role.HR) {
            String domain = extractDomain(email);
            Company company = companyRepository.save(Company.builder()
                    .user(saved)
                    .companyName(fullName)
                    .domain(domain)
                    .verificationStatus("PENDING")
                    .build());
            employerProfileRepository.save(EmployerProfile.builder()
                    .user(saved)
                    .companyName(company.getCompanyName())
                    .build());
            verificationStatus = company.getVerificationStatus();
        }
        String jwtToken = jwtService.generateToken(saved);

        return AuthResponse.builder()
                .token(jwtToken)
                .message("User registered successfully!")
                .user(toSummary(saved, verificationStatus))
                .build();
    }

    @Transactional
    public AuthResponse registerOrLoginGoogleEmployer(GoogleEmployerAuthRequest request) {
        GoogleTokenVerifier.GoogleTokenClaims claims = googleTokenVerifier.verify(
                request != null ? request.getIdToken() : null
        );
        if (!claims.emailVerified()) {
            throw new SecurityException("Google account email is not verified.");
        }
        String email = claims.email().trim().toLowerCase();
        String domain = extractDomain(email);
        if (FREE_PERSONAL_DOMAINS.contains(domain)) {
            throw new IllegalArgumentException("Personal email domains (" + domain + ") are rejected for Employers. Use an official Google Workspace domain.");
        }
        String hd = claims.hostedDomain();
        if (hd == null || hd.isBlank() || FREE_PERSONAL_DOMAINS.contains(hd.toLowerCase()) || !email.endsWith("@" + hd.toLowerCase())) {
            throw new SecurityException("Verified Google Workspace corporate domain (hd claim) is required for Employer verification.");
        }

        final User existingUser = userRepository.findByEmail(email).orElse(null);
        User user;
        Company company;
        if (existingUser != null) {
            if (existingUser.getRole() != Role.HR) {
                throw new SecurityException("This email is registered under a non-employer role.");
            }
            user = existingUser;
            company = companyRepository.findByUser(existingUser).orElseGet(() -> companyRepository.save(Company.builder()
                    .user(existingUser)
                    .companyName(resolveCompanyName(request, existingUser.getFullName(), hd))
                    .domain(hd.toLowerCase())
                    .verificationStatus("ACTIVE".equalsIgnoreCase(existingUser.getAccountStatus()) ? "VERIFIED" : "PENDING")
                    .build()));
        } else {
            String displayName = (claims.fullName() != null && !claims.fullName().isBlank())
                    ? claims.fullName()
                    : email.substring(0, email.indexOf('@'));
            String compName = resolveCompanyName(request, displayName, hd);
            user = userRepository.save(User.builder()
                    .fullName(displayName)
                    .email(email)
                    .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                    .role(Role.HR)
                    .accountStatus("PENDING_VERIFICATION")
                    .build());
            company = companyRepository.save(Company.builder()
                    .user(user)
                    .companyName(compName)
                    .domain(hd.toLowerCase())
                    .gstin(request != null ? request.getGstin() : null)
                    .website(request != null ? request.getWebsite() : null)
                    .designation(request != null ? request.getDesignation() : null)
                    .verificationStatus("PENDING")
                    .build());
            employerProfileRepository.save(EmployerProfile.builder()
                    .user(user)
                    .companyName(compName)
                    .build());
        }

        String jwtToken = jwtService.generateToken(user);
        return AuthResponse.builder()
                .token(jwtToken)
                .message("Employer Google Workspace authentication successful (" + user.getAccountStatus() + ")")
                .user(toSummary(user, company.getVerificationStatus()))
                .build();
    }

    private String resolveCompanyName(GoogleEmployerAuthRequest req, String fallback, String hd) {
        if (req != null && req.getCompanyName() != null && !req.getCompanyName().isBlank()) {
            return req.getCompanyName().trim();
        }
        return (hd != null && !hd.isBlank()) ? hd : fallback;
    }

    private String extractDomain(String email) {
        int at = email.lastIndexOf('@');
        return at >= 0 ? email.substring(at + 1).toLowerCase() : "";
    }

    public AuthResponse loginUser(LoginRequest request) {
        String email = request.getEmail() == null ? "" : request.getEmail().trim().toLowerCase();
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(email, request.getPassword())
        );

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        if (request.getPortal() != null && !request.getPortal().isBlank()) {
            String p = request.getPortal().trim().toUpperCase();
            boolean isEmployerPortal = "EMPLOYER".equals(p) || "HR".equals(p);
            boolean isStudentPortal = "STUDENT".equals(p);
            if (isEmployerPortal && user.getRole() == Role.STUDENT) {
                throw new SecurityException("Student accounts cannot sign in through the Employer portal.");
            }
            if (isStudentPortal && user.getRole() == Role.HR) {
                throw new SecurityException("Employer accounts cannot sign in through the Student portal.");
            }
        }

        String jwtToken = jwtService.generateToken(user);

        return AuthResponse.builder()
                .token(jwtToken)
                .message("Login successful")
                .user(toSummary(user))
                .build();
    }

    public AuthResponse.UserSummary getUserByToken(String token) {
        String email = jwtService.extractUsername(token);
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found"));
        return toSummary(user);
    }

    private AuthResponse.UserSummary toSummary(User user) {
        return toSummary(user, null);
    }

    private AuthResponse.UserSummary toSummary(User user, String verificationStatus) {
        return AuthResponse.UserSummary.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .role(user.getRole().name())
                .accountStatus(user.getAccountStatus())
                .verificationStatus(verificationStatus)
                .build();
    }

    // --- Admin Methods ---
    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    public String toggleUserStatus(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        user.setEnabled(!user.isEnabled());
        userRepository.save(user);

        return "User status updated to: " + (user.isEnabled() ? "ACTIVE" : "SUSPENDED");
    }
}
