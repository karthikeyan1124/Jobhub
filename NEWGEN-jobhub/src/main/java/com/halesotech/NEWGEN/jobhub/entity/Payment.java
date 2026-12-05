package com.halesotech.NEWGEN.jobhub.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "payments")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password", "authorities"})
    private User user;

    @Column(nullable = false, length = 60)
    private String purpose; // VIDEO_UNLOCK, ATS_RESUME_BUILDER

    @Column(name = "reference_id", length = 160)
    private String referenceId;

    @Column(name = "amount_paise", nullable = false)
    private Integer amountPaise;

    @Column(name = "amount_inr", nullable = false)
    private Integer amountInr;

    @Builder.Default
    @Column(nullable = false, length = 16)
    private String currency = "INR";

    @Column(name = "order_id", nullable = false, unique = true, length = 120)
    private String orderId;

    @Column(name = "razorpay_payment_id", length = 160)
    private String razorpayPaymentId;

    @Column(name = "razorpay_signature", length = 255)
    private String razorpaySignature;

    @Builder.Default
    @Column(nullable = false, length = 40)
    private String status = "CREATED"; // CREATED, CAPTURED, FAILED

    @Builder.Default
    @Column(nullable = false, length = 40)
    private String mode = "QR_DEMO"; // QR_DEMO, RAZORPAY_LIVE

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.updatedAt = this.createdAt;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
