package com.halesotech.NEWGEN.jobhub;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.halesotech.NEWGEN.jobhub.entity.Company;
import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.PasswordResetToken;
import com.halesotech.NEWGEN.jobhub.entity.Role;
import com.halesotech.NEWGEN.jobhub.entity.Subscription;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.*;
import com.halesotech.NEWGEN.jobhub.security.GoogleTokenVerifier;
import com.halesotech.NEWGEN.jobhub.security.JwtService;
import com.halesotech.NEWGEN.jobhub.service.JobAggregationService;
import com.halesotech.NEWGEN.jobhub.service.PasswordResetService;
import com.halesotech.NEWGEN.jobhub.service.SmartJobSearchService;
import com.halesotech.NEWGEN.jobhub.service.SubscriptionService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class NewgenJobhubApplicationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private JobRepository jobRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private StudentProfileRepository studentProfileRepository;
    @Autowired private SavedJobRepository savedJobRepository;
    @Autowired private JobApplicationRepository jobApplicationRepository;
    @Autowired private NotificationRepository notificationRepository;
    @Autowired private SubscriptionRepository subscriptionRepository;
    @Autowired private CompanyRepository companyRepository;
    @Autowired private EmployerProfileRepository employerProfileRepository;
    @Autowired private AuditLogRepository auditLogRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private VideoEntitlementRepository videoEntitlementRepository;
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private JwtService jwtService;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private SmartJobSearchService smartJobSearchService;
    @Autowired private JobAggregationService aggregationService;
    @Autowired private SubscriptionService subscriptionService;

    @MockitoBean
    private GoogleTokenVerifier googleTokenVerifier;

    @Test
    void contextLoadsAndSeedCatalogPresent() {
        List<Job> active = jobRepository.findByIsActiveTrueAndIsApprovedTrueOrderByCreatedAtDesc();
        assertThat(active).isNotEmpty();
    }

    @Test
    void naturalLanguageSearchParsesIndianQueries() {
        Map<String, Object> bcom = smartJobSearchService.parseNaturalLanguageQuery("B.Com fresher jobs in Chennai");
        assertThat(bcom.get("qualification")).isEqualTo("B.Com");
        assertThat(bcom.get("location")).isEqualTo("Chennai");
        assertThat(bcom.get("experienceMax")).isEqualTo(1);

        Map<String, Object> bba = smartJobSearchService.parseNaturalLanguageQuery("BBA jobs with ₹20,000 salary");
        assertThat(bba.get("qualification")).isEqualTo("BBA");
        assertThat(bba.get("salaryMin")).isEqualTo(20000);

        Map<String, Object> bca = smartJobSearchService.parseNaturalLanguageQuery("Paid internships for BCA students");
        assertThat(bca.get("qualification")).isEqualTo("BCA");
        assertThat(bca.get("internship")).isEqualTo(true);
    }

    @Test
    void aggregationValidationAndDedupeHashDeterministic() {
        String h1 = aggregationService.computeDedupeHash("Junior Accountant", "FinEdge Solutions", "Chennai");
        String h2 = aggregationService.computeDedupeHash(" junior  accountant ", "FINEDGE SOLUTIONS", "chennai");
        assertThat(h1).isEqualTo(h2);

        assertThat(aggregationService.isValidApplicationUrl("https://careers.example.com/apply/1")).isTrue();
        assertThat(aggregationService.isValidApplicationUrl("javascript:alert(1)")).isFalse();
        assertThat(aggregationService.isValidApplicationUrl("")).isFalse();
    }

    @Test
    void endToEndStudentDiscoveryCareerFitLearningAiAndSecurity() throws Exception {
        String email = "student_" + UUID.randomUUID().toString().substring(0, 8) + "@newgen.test";
        String regJson = objectMapper.writeValueAsString(Map.of(
                "fullName", "Karthik Test",
                "email", email,
                "password", "Secret123!",
                "role", "STUDENT"
        ));

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(regJson))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode authNode = objectMapper.readTree(regRes.getResponse().getContentAsString());
        String token = authNode.get("token").asText();
        assertThat(token).isNotBlank();

        // Update StudentProfile in MySQL
        mockMvc.perform(put("/api/student/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "qualification", "B.Com",
                                "city", "Chennai",
                                "skills", "Excel, Accounting",
                                "experienceYears", 0
                        ))))
                .andExpect(status().isOk());

        // Public Smart Search & Salary Histogram
        MvcResult jobsRes = mockMvc.perform(get("/api/jobs?q=B.Com+fresher+jobs+in+Chennai"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode content = objectMapper.readTree(jobsRes.getResponse().getContentAsString()).get("content");
        assertThat(content.isArray()).isTrue();
        assertThat(content.size()).isGreaterThan(0);

        long jobId = content.get(0).get("id").asLong();

        // CareerFit AI breakdown with authenticated student profile
        mockMvc.perform(get("/api/careerfit/" + jobId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.overallScore").isNumber())
                .andExpect(jsonPath("$.strengths").isArray());

        // Learn Before You Apply videos MUST require authentication (Sign In / Sign Up first)
        mockMvc.perform(get("/api/learning/job/" + jobId))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/learning/videos?topic=Java"))
                .andExpect(status().isForbidden());

        // Signed-in user can watch tutorials & interview prep videos
        mockMvc.perform(get("/api/learning/job/" + jobId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.learnMissingSkills").isArray())
                .andExpect(jsonPath("$.prepareForInterview").isArray());

        // Save job -> Apply job -> Notifications created
        mockMvc.perform(post("/api/saved-jobs/job/" + jobId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/applications/job/" + jobId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coverLetter\":\"Ready to learn and contribute\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").exists());

        // AI Resume Analyzer & Roadmap
        mockMvc.perform(post("/api/ai/resume-analyze")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetRole\":\"Junior Accountant\",\"resumeText\":\"B.Com student@mail.com Tally Excel project 20% faster\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atsScore").isNumber());

        mockMvc.perform(post("/api/ai/roadmap")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetRole\":\"Data Analyst\",\"qualification\":\"BCA\",\"missingSkills\":\"SQL, Power BI\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.phases").isArray());

        // Student cannot access Admin endpoints (403 Forbidden)
        mockMvc.perform(get("/api/admin/overview")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());

        // Clean up test user & dependent records in safe FK order
        User created = userRepository.findByEmail(email).orElse(null);
        if (created != null) {
            notificationRepository.deleteAllInBatch(notificationRepository.findByUserOrderByCreatedAtDesc(created));
            jobApplicationRepository.deleteAllInBatch(jobApplicationRepository.findByStudent(created));
            savedJobRepository.deleteAllInBatch(savedJobRepository.findByStudent(created));
            studentProfileRepository.findByUser(created).ifPresent(sp -> studentProfileRepository.deleteById(sp.getId()));
            userRepository.deleteById(created.getId());
        }
    }

    @Test
    void razorpaySignatureVerificationEnforcesValidHmac() throws Exception {
        String email = "pay_" + UUID.randomUUID().toString().substring(0, 8) + "@newgen.test";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Pay Test",
                                "email", email,
                                "password", "Secret123!",
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();
        User u = userRepository.findByEmail(email).orElseThrow();

        // Inject deterministic test secret only in test scope
        ReflectionTestUtils.setField(subscriptionService, "razorpayKeyId", "rzp_test_key");
        ReflectionTestUtils.setField(subscriptionService, "razorpayKeySecret", "test_secret_123");

        String orderId = "order_test_" + UUID.randomUUID().toString().substring(0, 6);
        Subscription sub = subscriptionRepository.save(Subscription.builder()
                .user(u)
                .planCode("CAREER_PRO_MONTHLY")
                .planName("Career Pro Membership")
                .amountInr(99)
                .razorpayOrderId(orderId)
                .status("CREATED")
                .build());

        // Forged signature MUST be rejected and NOT activate plan
        mockMvc.perform(post("/api/subscriptions/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", orderId,
                                "razorpayPaymentId", "pay_123",
                                "razorpaySignature", "forged_bad_sig"
                        ))))
                .andExpect(status().isForbidden());

        assertThat(subscriptionRepository.findById(sub.getId()).orElseThrow().getStatus()).isEqualTo("FAILED");

        // Valid HMAC-SHA256 signature activates subscription
        String validSig = subscriptionService.hmacSha256(orderId + "|pay_999", "test_secret_123");
        mockMvc.perform(post("/api/subscriptions/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpayOrderId", orderId,
                                "razorpayPaymentId", "pay_999",
                                "razorpaySignature", validSig
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        notificationRepository.deleteAll(notificationRepository.findByUserOrderByCreatedAtDesc(u));
        subscriptionRepository.deleteAll(subscriptionRepository.findByUserOrderByCreatedAtDesc(u));
        userRepository.delete(u);
    }

    @Test
    void googleWorkspaceEmployerVerificationAdminApprovalAndPublicRoutes() throws Exception {
        // 1. Reject personal email domains & missing hd claim on /api/auth/google-employer
        for (String freeDomain : List.of("gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "rediffmail.com")) {
            Mockito.when(googleTokenVerifier.verify("tok_" + freeDomain)).thenReturn(
                    new GoogleTokenVerifier.GoogleTokenClaims("user@" + freeDomain, true, null, "Free User", "aud")
            );
            mockMvc.perform(post("/api/auth/google-employer")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"idToken\":\"tok_" + freeDomain + "\"}"))
                    .andExpect(status().is4xxClientError());
        }

        // 2. Valid Google Workspace token creates PENDING_VERIFICATION employer & PENDING company
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String corpEmail = "hr_" + suffix + "@techcorp.in";
        Mockito.when(googleTokenVerifier.verify("tok_corp_" + suffix)).thenReturn(
                new GoogleTokenVerifier.GoogleTokenClaims(corpEmail, true, "techcorp.in", "Priya Corp", "aud")
        );
        MvcResult empRes = mockMvc.perform(post("/api/auth/google-employer")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idToken\":\"tok_corp_" + suffix + "\",\"companyName\":\"TechCorp India\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.accountStatus").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.user.verificationStatus").value("PENDING"))
                .andReturn();

        JsonNode empJson = objectMapper.readTree(empRes.getResponse().getContentAsString());
        String hrToken = empJson.get("token").asText();
        long hrUserId = empJson.path("user").path("id").asLong();

        // 3. PENDING_VERIFICATION employer is blocked from posting jobs (403 Forbidden)
        String jobPayload = objectMapper.writeValueAsString(Map.of(
                "title", "Backend Java Engineer " + suffix,
                "description", "Spring Boot & MySQL",
                "location", "Chennai",
                "salary", "₹45,000/month",
                "skillsRequired", "Java, Spring Boot"
        ));
        mockMvc.perform(post("/api/jobs")
                        .header("Authorization", "Bearer " + hrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jobPayload))
                .andExpect(status().isForbidden());

        // 4. Admin approves employer -> ACTIVE + VERIFIED + audit_logs + approval notification
        User admin = userRepository.save(User.builder()
                .fullName("Admin Reviewer")
                .email("admin_" + suffix + "@newgen.test")
                .password(passwordEncoder.encode("AdminPass123!"))
                .role(Role.ADMIN)
                .accountStatus("ACTIVE")
                .build());
        String adminToken = jwtService.generateToken(admin);

        mockMvc.perform(patch("/api/admin/employers/" + hrUserId + "/approve")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.verificationStatus").value("VERIFIED"));

        User hrUser = userRepository.findById(hrUserId).orElseThrow();
        Company comp = companyRepository.findByUser(hrUser).orElseThrow();
        assertThat(hrUser.getAccountStatus()).isEqualTo("ACTIVE");
        assertThat(comp.getVerificationStatus()).isEqualTo("VERIFIED");
        assertThat(auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("USER", hrUserId)).isNotEmpty();
        assertThat(notificationRepository.findByUserOrderByCreatedAtDesc(hrUser)).isNotEmpty();

        // 5. Approved employer can now post jobs
        MvcResult createdJob = mockMvc.perform(post("/api/jobs")
                        .header("Authorization", "Bearer " + hrToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jobPayload))
                .andExpect(status().isOk())
                .andReturn();
        long postedJobId = objectMapper.readTree(createdJob.getResponse().getContentAsString()).get("id").asLong();

        // 6. Public vs Authenticated Routes
        MvcResult pubList = mockMvc.perform(get("/api/public/jobs")).andExpect(status().isOk()).andReturn();
        long seedJobId = objectMapper.readTree(pubList.getResponse().getContentAsString()).path("content").get(0).get("id").asLong();
        mockMvc.perform(get("/api/public/jobs/" + seedJobId)).andExpect(status().isOk());
        mockMvc.perform(put("/api/admin/jobs/" + postedJobId + "/approve")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/public/jobs/" + postedJobId)).andExpect(status().isOk());
        mockMvc.perform(get("/api/applications/my-applications")).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/learning/videos")).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/payments/check")).andExpect(status().isForbidden());
        mockMvc.perform(get("/api/ats/check")).andExpect(status().isForbidden());
        mockMvc.perform(post("/api/ai/roadmap").contentType(MediaType.APPLICATION_JSON).content("{\"targetRole\":\"Java\"}"))
                .andExpect(status().isForbidden());

        // Cleanup
        jobRepository.deleteById(postedJobId);
        auditLogRepository.deleteAll(auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("USER", hrUserId));
        notificationRepository.deleteAll(notificationRepository.findByUserOrderByCreatedAtDesc(hrUser));
        companyRepository.delete(comp);
        userRepository.deleteById(hrUserId);
        userRepository.delete(admin);
    }

    @Test
    void qrDemoPaymentUnlocksVideoAndAtsResumeBuilder() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "qr_" + suffix + "@newgen.test";
        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "QR Demo Student",
                                "email", email,
                                "password", "Pass1234!",
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(reg.getResponse().getContentAsString()).get("token").asText();
        User student = userRepository.findByEmail(email).orElseThrow();

        MvcResult vidOrder = mockMvc.perform(post("/api/payments/create-order")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"VIDEO_UNLOCK\",\"referenceId\":\"1:video:2\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("QR_DEMO"))
                .andExpect(jsonPath("$.amountInr").value(1))
                .andExpect(jsonPath("$.amountPaise").value(100))
                .andExpect(jsonPath("$.upiUri").isString())
                .andReturn();
        String vidOrderId = objectMapper.readTree(vidOrder.getResponse().getContentAsString()).get("orderId").asText();

        mockMvc.perform(get("/api/payments/status/" + vidOrderId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.verified").value(false));

        mockMvc.perform(post("/api/payments/verify-qr-demo")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "orderId", vidOrderId,
                                "utrReference", "412345678901"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        mockMvc.perform(get("/api/payments/status/" + vidOrderId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(videoEntitlementRepository.existsByUserAndVideoKey(student, "1:video:2")).isTrue();
        assertThat(paymentRepository.findFirstByOrderId(vidOrderId).orElseThrow().getRazorpayPaymentId())
                .isEqualTo("QR_DEMO_412345678901");

        MvcResult atsOrder = mockMvc.perform(post("/api/payments/create-order")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"ATS_RESUME_BUILDER\",\"referenceId\":\"ats_pro\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amountInr").value(149))
                .andReturn();
        String atsOrderId = objectMapper.readTree(atsOrder.getResponse().getContentAsString()).get("orderId").asText();

        mockMvc.perform(post("/api/payments/verify-qr-demo")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "orderId", atsOrderId,
                                "utrReference", "498765432109"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        assertThat(studentProfileRepository.findByUser(student).orElseThrow().isAtsUnlocked()).isTrue();
        mockMvc.perform(get("/api/ats/status").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atsUnlocked").value(true));

        videoEntitlementRepository.deleteAll(videoEntitlementRepository.findByUser(student));
        paymentRepository.deleteAll(paymentRepository.findByUserOrderByCreatedAtDesc(student));
        studentProfileRepository.findByUser(student).ifPresent(studentProfileRepository::delete);
        userRepository.deleteById(student.getId());
    }

    @Test
    void forgotPasswordAndResetFlow() throws Exception {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String email = "reset_" + suffix + "@newgen.test";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Reset Tester",
                                "email", email,
                                "password", "OldPass123!",
                                "role", "STUDENT"
                        ))))
                .andExpect(status().isCreated());
        User user = userRepository.findByEmail(email).orElseThrow();

        // 1. Valid email submission -> generic message, no token exposed, SHA-256 hash stored
        MvcResult validReq = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("If an account with that email exists, password reset instructions have been sent."))
                .andReturn();
        assertThat(validReq.getResponse().getContentAsString()).doesNotContain("token");
        assertThat(passwordResetTokenRepository.findByUserAndUsedAtIsNull(user)).hasSize(1);

        // 2. Unknown email submission -> exact same generic message (prevents enumeration)
        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "unknown_" + suffix + "@newgen.test"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("If an account with that email exists, password reset instructions have been sent."));

        // 3. Invalid token -> rejected
        mockMvc.perform(get("/api/auth/reset-password/validate").param("token", "invalid-token-xyz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false));
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", "invalid-token-xyz", "newPassword", "NewPass123!"))))
                .andExpect(status().isBadRequest());

        // 4. Expired token -> rejected
        String expiredRaw = PasswordResetService.generateSecureToken();
        passwordResetTokenRepository.save(PasswordResetToken.builder()
                .user(user)
                .tokenHash(PasswordResetService.sha256Hex(expiredRaw))
                .expiresAt(java.time.LocalDateTime.now().minusMinutes(5))
                .build());
        mockMvc.perform(get("/api/auth/reset-password/validate").param("token", expiredRaw))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false));
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", expiredRaw, "newPassword", "NewPass123!"))))
                .andExpect(status().isBadRequest());

        // 5. Valid token -> reset password succeeds & token is invalidated
        String freshRaw = PasswordResetService.generateSecureToken();
        passwordResetTokenRepository.save(PasswordResetToken.builder()
                .user(user)
                .tokenHash(PasswordResetService.sha256Hex(freshRaw))
                .expiresAt(java.time.LocalDateTime.now().plusMinutes(15))
                .build());
        mockMvc.perform(get("/api/auth/reset-password/validate").param("token", freshRaw))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true));
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", freshRaw, "newPassword", "NewPass123!"))))
                .andExpect(status().isOk());

        // 6. Reuse of already-used token -> rejected
        mockMvc.perform(get("/api/auth/reset-password/validate").param("token", freshRaw))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(false));
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("token", freshRaw, "newPassword", "AnotherPass123!"))))
                .andExpect(status().isBadRequest());

        // 7. Old password fails (401), new password succeeds (200 + JWT)
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", "OldPass123!"))))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", "NewPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isString());

        // Cleanup
        passwordResetTokenRepository.deleteAll(passwordResetTokenRepository.findAll().stream()
                .filter(t -> t.getUser().getId().equals(user.getId())).toList());
        auditLogRepository.deleteAll(auditLogRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc("USER", user.getId()));
        studentProfileRepository.findByUser(user).ifPresent(studentProfileRepository::delete);
        userRepository.deleteById(user.getId());
    }
}
