package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.dto.AuthResponse;
import com.halesotech.NEWGEN.jobhub.dto.GoogleEmployerAuthRequest;
import com.halesotech.NEWGEN.jobhub.dto.LoginRequest;
import com.halesotech.NEWGEN.jobhub.dto.RegisterRequest;
import com.halesotech.NEWGEN.jobhub.service.PasswordResetService;
import com.halesotech.NEWGEN.jobhub.service.UserService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UserService userService;
    private final PasswordResetService passwordResetService;

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(userService.registerUser(request));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @PostMapping("/google-employer")
    public ResponseEntity<?> googleEmployer(@RequestBody GoogleEmployerAuthRequest request) {
        return ResponseEntity.ok(userService.registerOrLoginGoogleEmployer(request));
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        try {
            return ResponseEntity.ok(userService.loginUser(request));
        } catch (AuthenticationException | IllegalArgumentException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("error", "Invalid email or password."));
        }
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> body, HttpServletRequest httpRequest) {
        try {
            String email = body != null ? body.get("email") : null;
            String forwarded = httpRequest.getHeader("X-Forwarded-For");
            String clientIp = (forwarded != null && !forwarded.isBlank())
                    ? forwarded.split(",")[0].trim()
                    : httpRequest.getRemoteAddr();
            return ResponseEntity.ok(passwordResetService.requestPasswordReset(email, clientIp));
        } catch (PasswordResetService.RateLimitExceededException e) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(Map.of("error", e.getMessage()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/reset-password/validate")
    public ResponseEntity<Map<String, Object>> validateResetToken(@RequestParam(required = false) String token) {
        return ResponseEntity.ok(passwordResetService.validateToken(token));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> body) {
        try {
            String token = body != null ? body.get("token") : null;
            String newPassword = body != null ? body.get("newPassword") : null;
            return ResponseEntity.ok(passwordResetService.resetPassword(token, newPassword));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @GetMapping("/me")
    public ResponseEntity<?> me(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return ResponseEntity.ok(Map.of("authenticated", false));
        }
        try {
            AuthResponse.UserSummary summary = userService.getUserByToken(authHeader.substring(7));
            return ResponseEntity.ok(Map.of(
                    "authenticated", true,
                    "id", summary.getId(),
                    "fullName", summary.getFullName(),
                    "email", summary.getEmail(),
                    "role", summary.getRole()
            ));
        } catch (Exception e) {
            return ResponseEntity.ok(Map.of("authenticated", false));
        }
    }
}
