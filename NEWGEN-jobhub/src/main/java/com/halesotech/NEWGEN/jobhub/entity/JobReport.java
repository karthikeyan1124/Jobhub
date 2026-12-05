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
@Table(name = "job_reports")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class JobReport {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "job_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "applications", "savedJobs"})
    private Job job;

    private String reporterEmail;

    @Column(nullable = false)
    private String reason;

    @Column(length = 1000)
    private String details;

    @Builder.Default
    private String status = "OPEN"; // OPEN, REVIEWED, RESOLVED

    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
    }
}
