package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.dto.AuthResponse;
import com.halesotech.NEWGEN.jobhub.dto.LoginRequest;
import com.halesotech.NEWGEN.jobhub.dto.RegisterRequest;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import com.halesotech.NEWGEN.jobhub.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import java.util.List;


@Service
@RequiredArgsConstructor
public class UserService {


    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;

    public String registerUser(RegisterRequest request) {

        // 1. Check if email exists
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new RuntimeException("Email is already in use!");
        }

        // 2. Build the User entity
        User user = User.builder()
                .fullName(request.getFullName())
                .email(request.getEmail())
                .password(passwordEncoder.encode(request.getPassword())) // Hash password
                .role(request.getRole())
                .build();

        // 3. Save to database
        userRepository.save(user);



        return "User registered successfully!";
    }
    public AuthResponse loginUser(LoginRequest request) {
        // 1. Authenticate the user (Spring Security does the password check here)
        authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        request.getEmail(),
                        request.getPassword()
                )
        );

        // 2. Fetch the user
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new RuntimeException("User not found"));

        // 3. Generate the JWT
        var jwtToken = jwtService.generateToken(user);

        // 4. Return the token
        return AuthResponse.builder()
                .token(jwtToken)
                .build();
    }
    // --- Admin Methods ---
    public List<User> getAllUsers() {
        return userRepository.findAll();
    }

    public String toggleUserStatus(Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        user.setEnabled(!user.isEnabled()); // Toggle true/false
        userRepository.save(user);

        return "User status updated to: " + (user.isEnabled() ? "ACTIVE" : "SUSPENDED");
    }

}