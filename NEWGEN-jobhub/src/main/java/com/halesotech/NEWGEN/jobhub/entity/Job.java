package com.halesotech.NEWGEN.jobhub.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "jobs")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class Job {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    @Column(nullable = false, length = 4000)
    private String description;

    @Column(nullable = false)
    private String location;

    @Column(nullable = false)
    private String jobType; // Full-time, Part-time, Internship, Contract

    private String salary;
    private String experienceRequired;

    // Structured Indian job marketplace fields
    private String companyName;
    private String companyLogoUrl;
    private String qualification;
    private String specialization;

    @Column(length = 1000)
    private String skillsRequired;

    private Integer salaryMin; // Monthly INR
    private Integer salaryMax; // Monthly INR
    private String employmentType; // Full-day, Flexible schedule, Shift work, Part-time
    private String workMode; // Remote, Hybrid, Office

    @Builder.Default
    private boolean isInternship = false;

    private String category;
    private Integer experienceMinYears;
    private Integer experienceMaxYears;
    private LocalDate applicationDeadline;

    @Column(length = 1000)
    private String applyUrl;

    private String sourceName;
    private String externalId;
    private String dedupeHash;

    @Builder.Default
    private boolean isVerifiedEmployer = false;

    @Builder.Default
    private boolean isExpired = false;

    @Builder.Default
    private Integer applicantCount = 0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "employer_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password", "authorities"})
    private User employer; // The HR user or system aggregator owner

    @Builder.Default
    @Column(nullable = false)
    private boolean isActive = true; // Admin can set to false to suspend

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime lastUpdatedAt;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        this.lastUpdatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.lastUpdatedAt = LocalDateTime.now();
    }

    @OneToMany(mappedBy = "job", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonIgnore
    private List<JobApplication> applications;

    @OneToMany(mappedBy = "job", cascade = CascadeType.ALL, orphanRemoval = true)
    @JsonIgnore
    private List<SavedJob> savedJobs;

    @Builder.Default
    private boolean isApproved = false; // Admin must approve before students see it
}