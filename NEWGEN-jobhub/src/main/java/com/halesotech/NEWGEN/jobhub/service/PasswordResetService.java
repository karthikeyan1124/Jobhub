package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.AuditLog;
import com.halesotech.NEWGEN.jobhub.entity.PasswordResetToken;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.AuditLogRepository;
import com.halesotech.NEWGEN.jobhub.repository.PasswordResetTokenRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

@Slf4j
@Service
@RequiredArgsConstructor
public class PasswordResetService {

    private static final int TOKEN_TTL_MINUTES = 15;
    private static final int MAX_RESET_REQUESTS_PER_WINDOW = 5;
    private static final long RATE_WINDOW_MILLIS = 60_000L;
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${app.frontend.url:http://localhost:5173}")
    private String frontendUrl;

    @Value("${spring.mail.host:}")
    private String smtpHost;

    @Value("${app.mail.from:no-reply@newgenjobhub.in}")
    private String mailFrom;

    public static class RateLimitExceededException extends RuntimeException {
        public RateLimitExceededException(String message) {
            super(message);
        }
    }

    private static final class WindowCounter {
        volatile long windowStart = System.currentTimeMillis();
        final AtomicInteger count = new AtomicInteger(0);
    }

    private final Map<String, WindowCounter> resetRateBuckets = new ConcurrentHashMap<>();
    private final AtomicLong lastCleanupAt = new AtomicLong(System.currentTimeMillis());

    @Transactional
    public Map<String, Object> requestPasswordReset(String rawEmail, String clientIp) {
        String email = rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
        if (email.isBlank() || !email.contains("@")) {
            throw new IllegalArgumentException("Please enter a valid email address.");
        }

        enforceRateLimit("ip:" + (clientIp == null ? "unknown" : clientIp));
        enforceRateLimit("email:" + email);

        userRepository.findByEmail(email).ifPresent(user -> {
            LocalDateTime now = LocalDateTime.now();
            List<PasswordResetToken> activeTokens = tokenRepository.findByUserAndUsedAtIsNull(user);
            for (PasswordResetToken existing : activeTokens) {
                existing.setUsedAt(now);
            }
            if (!activeTokens.isEmpty()) {
                tokenRepository.saveAll(activeTokens);
            }

            String rawToken = generateSecureToken();
            String tokenHash = sha256Hex(rawToken);

            tokenRepository.save(PasswordResetToken.builder()
                    .user(user)
                    .tokenHash(tokenHash)
                    .expiresAt(now.plusMinutes(TOKEN_TTL_MINUTES))
                    .build());

            auditLogRepository.save(AuditLog.builder()
                    .actorUserId(user.getId())
                    .action("PASSWORD_RESET_REQUESTED")
                    .targetType("USER")
                    .targetId(user.getId())
                    .details("Password reset token issued (expires in " + TOKEN_TTL_MINUTES + " min)")
                    .build());

            sendResetEmailIfConfigured(user.getEmail(), rawToken);
        });

        return Map.of(
                "message", "If an account with that email exists, password reset instructions have been sent."
        );
    }

    public Map<String, Object> validateToken(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return Map.of("valid", false, "reason", "Missing reset token.");
        }
        String hash = sha256Hex(rawToken.trim());
        return tokenRepository.findFirstByTokenHash(hash)
                .map(t -> {
                    if (t.getUsedAt() != null) {
                        return Map.<String, Object>of("valid", false, "reason", "This reset link has already been used.");
                    }
                    if (t.getExpiresAt().isBefore(LocalDateTime.now())) {
                        return Map.<String, Object>of("valid", false, "reason", "This reset link has expired.");
                    }
                    return Map.<String, Object>of("valid", true);
                })
                .orElse(Map.of("valid", false, "reason", "Invalid password reset link."));
    }

    @Transactional
    public Map<String, Object> resetPassword(String rawToken, String newPassword) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new IllegalArgumentException("Reset token is required.");
        }
        if (newPassword == null || newPassword.length() < 8) {
            throw new IllegalArgumentException("New password must be at least 8 characters long.");
        }

        String hash = sha256Hex(rawToken.trim());
        PasswordResetToken resetToken = tokenRepository.findFirstByTokenHash(hash)
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired password reset token."));

        LocalDateTime now = LocalDateTime.now();
        if (resetToken.getUsedAt() != null) {
            throw new IllegalStateException("This password reset token has already been used.");
        }
        if (resetToken.getExpiresAt().isBefore(now)) {
            throw new IllegalStateException("This password reset token has expired. Please request a new one.");
        }

        User user = resetToken.getUser();
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        resetToken.setUsedAt(now);
        tokenRepository.save(resetToken);

        auditLogRepository.save(AuditLog.builder()
                .actorUserId(user.getId())
                .action("PASSWORD_RESET_COMPLETED")
                .targetType("USER")
                .targetId(user.getId())
                .details("Password reset completed and token invalidated")
                .build());

        return Map.of("message", "Password has been reset successfully. You can now sign in with your new password.");
    }

    private void sendResetEmailIfConfigured(String recipientEmail, String rawToken) {
        JavaMailSender sender = mailSenderProvider.getIfAvailable();
        if (smtpHost == null || smtpHost.isBlank() || sender == null) {
            log.warn("SMTP is not configured (SMTP_HOST is empty). Password reset email was NOT sent for {}.", recipientEmail);
            return;
        }
        String base = (frontendUrl == null || frontendUrl.isBlank()) ? "http://localhost:5173" : frontendUrl.replaceAll("/+$", "");
        String resetLink = base + "/reset-password?token=" + rawToken;
        try {
            SimpleMailMessage msg = new SimpleMailMessage();
            msg.setFrom(mailFrom);
            msg.setTo(recipientEmail);
            msg.setSubject("New Gen Job Hub — Reset Your Password");
            msg.setText(
                    "We received a request to reset your New Gen Job Hub password.\n\n"
                    + "Reset link (valid for " + TOKEN_TTL_MINUTES + " minutes, single-use):\n"
                    + resetLink + "\n\n"
                    + "If you did not request this, you can safely ignore this email."
            );
            sender.send(msg);
            log.info("Password reset email dispatched to {}", recipientEmail);
        } catch (Exception ex) {
            log.error("Failed to send password reset email to {}: {}", recipientEmail, ex.getMessage());
        }
    }

    private void enforceRateLimit(String key) {
        long now = System.currentTimeMillis();
        long prev = lastCleanupAt.get();
        if (now - prev >= RATE_WINDOW_MILLIS && lastCleanupAt.compareAndSet(prev, now)) {
            resetRateBuckets.entrySet().removeIf(e -> now - e.getValue().windowStart > RATE_WINDOW_MILLIS * 2);
        }
        WindowCounter counter = resetRateBuckets.computeIfAbsent(key, k -> new WindowCounter());
        synchronized (counter) {
            if (now - counter.windowStart >= RATE_WINDOW_MILLIS) {
                counter.windowStart = now;
                counter.count.set(0);
            }
            if (counter.count.incrementAndGet() > MAX_RESET_REQUESTS_PER_WINDOW) {
                throw new RateLimitExceededException("Too many password reset requests. Please wait a minute and try again.");
            }
        }
    }

    public static String generateSecureToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
