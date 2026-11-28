package com.hireloop.controller;

import com.hireloop.model.UserAccount;
import com.hireloop.repository.UserAccountRepository;
import com.hireloop.service.AuthTokenService;
import com.hireloop.service.ResponseCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final UserAccountRepository userRepo;
    private final AuthTokenService tokenService;
    private final ResponseCacheService cacheService;

    public AuthController(UserAccountRepository userRepo,
                          AuthTokenService tokenService,
                          ResponseCacheService cacheService) {
        this.userRepo = userRepo;
        this.tokenService = tokenService;
        this.cacheService = cacheService;
    }

    @GetMapping("/health")
    public Map<String, Object> health() {
        return Map.of(
                "status", "UP",
                "service", "hireloop-springboot",
                "users", userRepo.count(),
                "cacheEntries", cacheService.size(),
                "virtualThreads", true
        );
    }

    @PostMapping("/auth/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {
        String email = safeTrim(body.get("email")).toLowerCase();
        String password = body.getOrDefault("password", "");
        String fullName = safeTrim(body.get("fullName"));
        String role = safeTrim(body.getOrDefault("role", "CANDIDATE")).toUpperCase();
        if (!"RECRUITER".equals(role)) {
            role = "CANDIDATE";
        }

        if (email.isEmpty() || !email.contains("@") || password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("error", "Valid email and password (6+ chars) are required."));
        }
        if (userRepo.findByEmailIgnoreCase(email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", "An account with this email already exists."));
        }

        UserAccount user = new UserAccount();
        user.setEmail(email);
        user.setFullName(fullName.isEmpty() ? email.substring(0, email.indexOf('@')) : fullName);
        user.setPasswordHash(tokenService.hashPassword(password));
        user.setRole(role);
        user.setSlug(user.getFullName().toLowerCase().replaceAll("[^a-z0-9]+", "-"));
        user.setTitle("RECRUITER".equals(role) ? "Technical Recruiter" : "Software Engineer");
        user.setLocation("Remote");
        user.setMatchScore(90);
        userRepo.save(user);

        String token = tokenService.issueToken(user.getEmail(), user.getRole());
        return ResponseEntity.status(HttpStatus.CREATED).body(authPayload(token, user));
    }

    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {
        String email = safeTrim(body.get("email")).toLowerCase();
        String password = body.getOrDefault("password", "");
        if (email.isEmpty() || password.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Email and password are required."));
        }

        UserAccount user = userRepo.findByEmailIgnoreCase(email).orElse(null);
        if (user == null || !tokenService.verifyPassword(password, user.getPasswordHash())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Invalid email or password."));
        }

        String token = tokenService.issueToken(user.getEmail(), user.getRole());
        return ResponseEntity.ok(authPayload(token, user));
    }

    @GetMapping("/auth/me")
    public ResponseEntity<?> me(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        UserAccount user = userRepo.findByEmailIgnoreCase(email)
                .orElseGet(() -> userRepo.findByEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL).orElse(null));
        if (user == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found"));
        }
        return ResponseEntity.ok(userSummary(user, tokenService.extractEmail(authHeader).isPresent()));
    }

    private Map<String, Object> authPayload(String token, UserAccount user) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("token", token);
        res.put("user", userSummary(user, true));
        return res;
    }

    private Map<String, Object> userSummary(UserAccount u, boolean authenticated) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId());
        m.put("fullName", u.getFullName());
        m.put("email", u.getEmail());
        m.put("role", u.getRole());
        m.put("slug", u.getSlug());
        m.put("title", u.getTitle());
        m.put("location", u.getLocation());
        m.put("stealthMode", u.isStealthMode());
        m.put("authenticated", authenticated);
        return m;
    }

    private String safeTrim(String s) {
        return s == null ? "" : s.trim();
    }
}
