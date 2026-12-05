package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Subscription;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.SubscriptionRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
@Transactional(noRollbackFor = SecurityException.class)
public class SubscriptionService {

    private final SubscriptionRepository subscriptionRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    @Value("${razorpay.key.id:}")
    private String razorpayKeyId;

    @Value("${razorpay.key.secret:}")
    private String razorpayKeySecret;

    private final RestClient restClient = RestClient.create();

    public record PlanDef(String code, String name, int amountInr, String billing, String description, List<String> features) {}

    public static final Map<String, PlanDef> PLANS = Map.of(
            "FREE", new PlanDef("FREE", "Free Explorer", 0, "forever", "Basic job discovery is always 100% free.", List.of("Unlimited job search & filters", "Basic CareerFit score", "Curated Learn Before You Apply videos", "Direct & external application links")),
            "RESUME_PRO_29", new PlanDef("RESUME_PRO_29", "AI Resume Audit Pass", 29, "one-time", "Deep ATS scoring + bullet rewrite suggestions.", List.of("ATS Score & Keyword Audit", "Action-verb bullet rewrites", "30-day access")),
            "INTERVIEW_PACK_39", new PlanDef("INTERVIEW_PACK_39", "Interview Prep Kit", 39, "one-time", "Role-specific mock Q&A & answer pointers.", List.of("Role-specific HR & Tech Q&A", "STAR answer templates", "30-day access")),
            "CAREERFIT_REPORT_49", new PlanDef("CAREERFIT_REPORT_49", "CareerFit Deep Report", 49, "one-time", "Detailed multi-job gap report & 6-week roadmap.", List.of("Deep skill-gap report", "Custom learning sequence", "30-day access")),
            "CAREER_PRO_MONTHLY", new PlanDef("CAREER_PRO_MONTHLY", "Career Pro Membership", 99, "monthly", "Full AI career suite & advanced CareerFit visibility.", List.of("All AI resume & interview tools", "Unlimited CareerFit deep reports", "Priority career roadmap & guidance", "Cancel anytime"))
    );

    public List<PlanDef> getAllPlans() {
        return List.of(
                PLANS.get("FREE"),
                PLANS.get("RESUME_PRO_29"),
                PLANS.get("INTERVIEW_PACK_39"),
                PLANS.get("CAREERFIT_REPORT_49"),
                PLANS.get("CAREER_PRO_MONTHLY")
        );
    }

    public Map<String, Object> getMySubscriptionStatus() {
        User user = getCurrentUser();
        List<Subscription> subs = subscriptionRepository.findByUserOrderByCreatedAtDesc(user);
        boolean isPro = subs.stream().anyMatch(s ->
                "ACTIVE".equals(s.getStatus())
                        && (s.getExpiresAt() == null || s.getExpiresAt().isAfter(LocalDateTime.now()))
                        && "CAREER_PRO_MONTHLY".equals(s.getPlanCode())
        );
        Set<String> activePlans = new LinkedHashSet<>();
        activePlans.add("FREE");
        for (Subscription s : subs) {
            if ("ACTIVE".equals(s.getStatus()) && (s.getExpiresAt() == null || s.getExpiresAt().isAfter(LocalDateTime.now()))) {
                activePlans.add(s.getPlanCode());
            }
        }
        return Map.of(
                "userEmail", user.getEmail(),
                "isCareerPro", isPro,
                "activePlans", activePlans,
                "subscriptions", subs,
                "razorpayConfigured", isRazorpayConfigured()
        );
    }

    public boolean hasActiveEntitlement(User user, String planCode) {
        if (user == null) return false;
        return subscriptionRepository.findByUserAndStatusOrderByCreatedAtDesc(user, "ACTIVE").stream()
                .filter(s -> s.getExpiresAt() == null || s.getExpiresAt().isAfter(LocalDateTime.now()))
                .anyMatch(s -> "CAREER_PRO_MONTHLY".equals(s.getPlanCode()) || planCode.equals(s.getPlanCode()));
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> createOrder(String planCode) {
        PlanDef plan = PLANS.get(planCode);
        if (plan == null || plan.amountInr() <= 0) {
            throw new IllegalArgumentException("Invalid paid plan code: " + planCode);
        }
        User user = getCurrentUser();

        if (!isRazorpayConfigured()) {
            // Create a CREATED order record without activating any paid entitlement
            String orderId = "order_unconfigured_" + UUID.randomUUID().toString().substring(0, 8);
            Subscription sub = subscriptionRepository.save(Subscription.builder()
                    .user(user)
                    .planCode(plan.code())
                    .planName(plan.name())
                    .amountInr(plan.amountInr())
                    .razorpayOrderId(orderId)
                    .status("CREATED")
                    .build());
            Map<String, Object> resp = new LinkedHashMap<>();
            resp.put("orderId", orderId);
            resp.put("amountPaise", plan.amountInr() * 100);
            resp.put("currency", "INR");
            resp.put("planCode", plan.code());
            resp.put("planName", plan.name());
            resp.put("subscriptionId", sub.getId());
            resp.put("gatewayConfigured", false);
            resp.put("message", "Razorpay credentials not configured on server (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET). Paid features stay locked until verified payment.");
            return resp;
        }

        // Call official Razorpay Orders API using Basic auth on backend only
        String authHeader = "Basic " + Base64.getEncoder().encodeToString((razorpayKeyId + ":" + razorpayKeySecret).getBytes(StandardCharsets.UTF_8));
        Map<String, Object> payload = Map.of(
                "amount", plan.amountInr() * 100,
                "currency", "INR",
                "receipt", "newgen_" + user.getId() + "_" + System.currentTimeMillis()
        );
        Map<String, Object> rzpOrder = restClient.post()
                .uri("https://api.razorpay.com/v1/orders")
                .header("Authorization", authHeader)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(Map.class);

        String rzpOrderId = rzpOrder != null ? String.valueOf(rzpOrder.get("id")) : "";
        if (rzpOrderId.isBlank()) {
            throw new RuntimeException("Unable to create Razorpay order.");
        }

        Subscription sub = subscriptionRepository.save(Subscription.builder()
                .user(user)
                .planCode(plan.code())
                .planName(plan.name())
                .amountInr(plan.amountInr())
                .razorpayOrderId(rzpOrderId)
                .status("CREATED")
                .build());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("orderId", rzpOrderId);
        out.put("amountPaise", plan.amountInr() * 100);
        out.put("currency", "INR");
        out.put("keyId", razorpayKeyId);
        out.put("planCode", plan.code());
        out.put("planName", plan.name());
        out.put("subscriptionId", sub.getId());
        out.put("gatewayConfigured", true);
        return out;
    }

    public Subscription verifyAndActivatePayment(String orderId, String paymentId, String signature) {
        if (!isRazorpayConfigured()) {
            throw new IllegalStateException("Razorpay server secret is not configured; cannot verify payment.");
        }
        if (orderId == null || orderId.isBlank() || paymentId == null || paymentId.isBlank() || signature == null || signature.isBlank()) {
            throw new IllegalArgumentException("orderId, paymentId, and signature are required.");
        }

        Subscription sub = subscriptionRepository.findFirstByRazorpayOrderId(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Subscription order not found."));

        User user = getCurrentUser();
        if (!sub.getUser().getId().equals(user.getId())) {
            throw new SecurityException("Not authorized for this payment order.");
        }

        String expectedSignature = hmacSha256(orderId + "|" + paymentId, razorpayKeySecret);
        boolean valid = MessageDigest.isEqual(
                expectedSignature.getBytes(StandardCharsets.UTF_8),
                signature.trim().toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8)
        );
        if (!valid) {
            sub.setStatus("FAILED");
            subscriptionRepository.save(sub);
            throw new SecurityException("Razorpay signature verification failed. Paid plan not activated.");
        }

        sub.setRazorpayPaymentId(paymentId);
        sub.setRazorpaySignature(signature);
        sub.setStatus("ACTIVE");
        sub.setExpiresAt(LocalDateTime.now().plusDays(30));
        Subscription saved = subscriptionRepository.save(sub);

        notificationService.notifyUser(
                user,
                "Plan Activated: " + sub.getPlanName(),
                "Your payment (" + paymentId + ") was verified and " + sub.getPlanName() + " is active for 30 days.",
                "SUBSCRIPTION",
                "/pricing.html"
        );
        return saved;
    }

    public String hmacSha256(String data, String secret) {
        try {
            Mac sha256Hmac = Mac.getInstance("HmacSHA256");
            SecretKeySpec secretKey = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
            sha256Hmac.init(secretKey);
            byte[] hash = sha256Hmac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (Exception e) {
            throw new RuntimeException("HMAC verification error", e);
        }
    }

    public boolean isRazorpayConfigured() {
        return razorpayKeyId != null && !razorpayKeyId.isBlank()
                && razorpayKeySecret != null && !razorpayKeySecret.isBlank();
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }
}
