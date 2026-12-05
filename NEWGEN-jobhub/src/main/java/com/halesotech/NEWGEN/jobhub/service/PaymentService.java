package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.*;
import com.halesotech.NEWGEN.jobhub.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(noRollbackFor = SecurityException.class)
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final VideoEntitlementRepository videoEntitlementRepository;
    private final StudentProfileRepository studentProfileRepository;
    private final UserRepository userRepository;
    private final AuditLogRepository auditLogRepository;

    @Value("${payment.mode:QR_DEMO}")
    private String paymentMode;

    @Value("${merchant.upi.id:karthikeyan1152005@oksbi}")
    private String merchantUpiId;

    @Value("${razorpay.key.id:}")
    private String razorpayKeyId;

    @Value("${razorpay.key.secret:}")
    private String razorpayKeySecret;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Authenticated user not found"));
    }

    public Map<String, Object> createOrder(String rawPurpose, String referenceId) {
        User user = getCurrentUser();
        String purpose = rawPurpose == null ? "" : rawPurpose.trim().toUpperCase(Locale.ROOT);
        int amountInr;
        if ("VIDEO_UNLOCK".equals(purpose)) {
            if (referenceId == null || referenceId.isBlank()) {
                throw new IllegalArgumentException("referenceId is required for VIDEO_UNLOCK.");
            }
            if (videoEntitlementRepository.existsByUserAndVideoKey(user, referenceId.trim())) {
                throw new IllegalStateException("This video is already unlocked for your account.");
            }
            amountInr = 1;
        } else if ("ATS_RESUME_BUILDER".equals(purpose)) {
            amountInr = 149;
        } else {
            throw new IllegalArgumentException("Unsupported payment purpose. Use VIDEO_UNLOCK or ATS_RESUME_BUILDER.");
        }

        int amountPaise = amountInr * 100;
        String orderId = "order_ng_" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
        String effectiveMode = (paymentMode == null || paymentMode.isBlank()) ? "QR_DEMO" : paymentMode.trim();

        Payment payment = paymentRepository.save(Payment.builder()
                .user(user)
                .purpose(purpose)
                .referenceId(referenceId != null ? referenceId.trim() : "ATS_RESUME_BUILDER")
                .amountPaise(amountPaise)
                .amountInr(amountInr)
                .currency("INR")
                .orderId(orderId)
                .status("CREATED")
                .mode(effectiveMode)
                .build());

        String upiUri = "upi://pay?pa=" + urlEncode(merchantUpiId)
                + "&pn=" + urlEncode("New Gen Job Hub")
                + "&am=" + amountInr
                + "&cu=INR"
                + "&tn=" + urlEncode(orderId);

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("mode", effectiveMode);
        resp.put("orderId", payment.getOrderId());
        resp.put("amountInr", amountInr);
        resp.put("amountPaise", amountPaise);
        resp.put("upiUri", upiUri);
        resp.put("merchantUpiId", merchantUpiId);
        resp.put("purpose", purpose);
        resp.put("referenceId", payment.getReferenceId());
        if ("RAZORPAY_LIVE".equalsIgnoreCase(effectiveMode) && razorpayKeyId != null && !razorpayKeyId.isBlank()) {
            resp.put("keyId", razorpayKeyId);
        }
        return resp;
    }

    @Transactional
    public Map<String, Object> verifyQrDemo(String orderId, String utrReference) {
        if (!"QR_DEMO".equalsIgnoreCase(paymentMode)) {
            throw new IllegalStateException("QR_DEMO verification is disabled when payment.mode=" + paymentMode);
        }
        if (orderId == null || orderId.isBlank()) {
            throw new IllegalArgumentException("orderId is required.");
        }
        String utr = utrReference == null ? "" : utrReference.trim();
        if (utr.length() < 6) {
            throw new IllegalArgumentException("Please enter a valid UPI Ref / UTR (min 6 characters).");
        }

        User user = getCurrentUser();
        Payment payment = paymentRepository.findFirstByOrderId(orderId.trim())
                .orElseThrow(() -> new IllegalArgumentException("Payment order not found."));
        if (!payment.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Cannot verify another user's payment order.");
        }
        if ("CAPTURED".equalsIgnoreCase(payment.getStatus())) {
            return Map.of(
                    "verified", true,
                    "alreadyCaptured", true,
                    "orderId", payment.getOrderId(),
                    "purpose", payment.getPurpose(),
                    "referenceId", payment.getReferenceId() != null ? payment.getReferenceId() : "",
                    "razorpayPaymentId", payment.getRazorpayPaymentId() != null ? payment.getRazorpayPaymentId() : ""
            );
        }

        payment.setStatus("CAPTURED");
        payment.setRazorpayPaymentId("QR_DEMO_" + utr);
        paymentRepository.save(payment);

        grantEntitlement(user, payment);

        auditLogRepository.save(AuditLog.builder()
                .actorUserId(user.getId())
                .action("PAYMENT_CAPTURED_QR_DEMO")
                .targetType("PAYMENT")
                .targetId(payment.getId())
                .details("Captured ₹" + payment.getAmountInr() + " (" + payment.getPurpose() + ") ref=" + payment.getReferenceId() + " utr=" + utr)
                .build());

        return Map.of(
                "verified", true,
                "orderId", payment.getOrderId(),
                "purpose", payment.getPurpose(),
                "referenceId", payment.getReferenceId() != null ? payment.getReferenceId() : "",
                "razorpayPaymentId", payment.getRazorpayPaymentId()
        );
    }

    @Transactional
    public Map<String, Object> verifyRazorpay(String orderId, String paymentId, String signature) {
        if (razorpayKeySecret == null || razorpayKeySecret.isBlank()) {
            throw new IllegalStateException("Razorpay secret is not configured on the server.");
        }
        User user = getCurrentUser();
        Payment payment = paymentRepository.findFirstByOrderId(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Payment order not found."));
        if (!payment.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Cannot verify another user's payment order.");
        }
        if ("CAPTURED".equalsIgnoreCase(payment.getStatus())) {
            return Map.of(
                    "verified", true,
                    "alreadyCaptured", true,
                    "orderId", payment.getOrderId(),
                    "purpose", payment.getPurpose(),
                    "referenceId", payment.getReferenceId() != null ? payment.getReferenceId() : "",
                    "razorpayPaymentId", payment.getRazorpayPaymentId() != null ? payment.getRazorpayPaymentId() : ""
            );
        }

        String expected = hmacSha256(orderId + "|" + paymentId, razorpayKeySecret);
        if (!MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                (signature == null ? "" : signature).getBytes(StandardCharsets.UTF_8))) {
            payment.setStatus("FAILED");
            paymentRepository.save(payment);
            throw new SecurityException("Razorpay signature verification failed.");
        }

        payment.setStatus("CAPTURED");
        payment.setRazorpayPaymentId(paymentId);
        payment.setRazorpaySignature(signature);
        paymentRepository.save(payment);

        grantEntitlement(user, payment);

        auditLogRepository.save(AuditLog.builder()
                .actorUserId(user.getId())
                .action("PAYMENT_CAPTURED_RAZORPAY")
                .targetType("PAYMENT")
                .targetId(payment.getId())
                .details("Captured Razorpay ₹" + payment.getAmountInr() + " (" + payment.getPurpose() + ") payId=" + paymentId)
                .build());

        return Map.of(
                "verified", true,
                "orderId", payment.getOrderId(),
                "purpose", payment.getPurpose(),
                "referenceId", payment.getReferenceId() != null ? payment.getReferenceId() : "",
                "razorpayPaymentId", paymentId
        );
    }

    public Map<String, Object> getPaymentStatus(String orderId) {
        if (orderId == null || orderId.isBlank()) {
            throw new IllegalArgumentException("orderId is required.");
        }
        User user = getCurrentUser();
        Payment payment = paymentRepository.findFirstByOrderId(orderId.trim())
                .orElseThrow(() -> new IllegalArgumentException("Payment order not found."));
        if (!payment.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Cannot check another user's payment order.");
        }

        String rawStatus = payment.getStatus() != null ? payment.getStatus().toUpperCase(Locale.ROOT) : "CREATED";
        boolean verified = "CAPTURED".equals(rawStatus);
        String normalizedStatus = verified ? "SUCCESS" : ("FAILED".equals(rawStatus) ? "FAILED" : "PENDING");

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("orderId", payment.getOrderId());
        resp.put("status", normalizedStatus);
        resp.put("rawStatus", rawStatus);
        resp.put("verified", verified);
        resp.put("purpose", payment.getPurpose());
        resp.put("referenceId", payment.getReferenceId() != null ? payment.getReferenceId() : "");
        resp.put("amountInr", payment.getAmountInr());
        resp.put("amountPaise", payment.getAmountPaise());
        resp.put("mode", payment.getMode());
        resp.put("razorpayPaymentId", payment.getRazorpayPaymentId() != null ? payment.getRazorpayPaymentId() : "");
        return resp;
    }

    public Map<String, Object> getMyEntitlements() {
        User user = getCurrentUser();
        boolean atsUnlocked = studentProfileRepository.findByUser(user)
                .map(StudentProfile::isAtsUnlocked)
                .orElse(false);
        List<String> videoKeys = videoEntitlementRepository.findByUser(user).stream()
                .map(VideoEntitlement::getVideoKey)
                .toList();
        return Map.of(
                "atsUnlocked", atsUnlocked,
                "unlockedVideoKeys", videoKeys,
                "paymentMode", paymentMode,
                "merchantUpiId", merchantUpiId
        );
    }

    private void grantEntitlement(User user, Payment payment) {
        if ("VIDEO_UNLOCK".equalsIgnoreCase(payment.getPurpose()) && payment.getReferenceId() != null) {
            String key = payment.getReferenceId();
            if (!videoEntitlementRepository.existsByUserAndVideoKey(user, key)) {
                Long parsedJobId = parseJobIdFromKey(key);
                videoEntitlementRepository.save(VideoEntitlement.builder()
                        .user(user)
                        .jobId(parsedJobId)
                        .videoKey(key)
                        .paymentId(payment.getId())
                        .build());
            }
        } else if ("ATS_RESUME_BUILDER".equalsIgnoreCase(payment.getPurpose())) {
            StudentProfile profile = studentProfileRepository.findByUser(user)
                    .orElseGet(() -> StudentProfile.builder().user(user).build());
            profile.setAtsUnlocked(true);
            studentProfileRepository.save(profile);
        }
    }

    private Long parseJobIdFromKey(String key) {
        try {
            String[] parts = key.split(":");
            return parts.length > 0 ? Long.parseLong(parts[0]) : null;
        } catch (Exception e) {
            return null;
        }
    }

    public String hmacSha256(String data, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : raw) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            throw new RuntimeException("Unable to compute HMAC-SHA256", e);
        }
    }

    private String urlEncode(String s) {
        return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8);
    }
}
