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
@Table(name = "video_entitlements", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"user_id", "video_key"})
})
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class VideoEntitlement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password", "authorities"})
    private User user;

    @Column(name = "job_id")
    private Long jobId;

    @Column(name = "video_key", nullable = false, length = 160)
    private String videoKey;

    @Column(name = "payment_id")
    private Long paymentId;

    @Column(name = "unlocked_at", updatable = false)
    private LocalDateTime unlockedAt;

    @PrePersist
    protected void onCreate() {
        this.unlockedAt = LocalDateTime.now();
    }
}
