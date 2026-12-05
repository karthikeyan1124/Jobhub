package com.halesotech.NEWGEN.jobhub.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "student_profiles")
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class StudentProfile {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", referencedColumnName = "id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password", "authorities"})
    private User user;

    private String mobileNumber;
    private String city;
    private String education;
    private String qualification; // e.g., B.Com, BBA, BCA, B.Tech, MBA
    private String specialization; // e.g., Accounting, Computer Science, Finance
    private String skills; // Comma separated
    private String experience;
    private Integer experienceYears;
    private String preferredLocations;
    private Integer expectedSalary; // Monthly INR
    private String workModePreference; // Remote, Hybrid, Office, Any
    private String targetRoles;
    private String resumeUrl; // Path to the uploaded file

    @Builder.Default
    @Column(name = "ats_unlocked", nullable = false)
    private boolean atsUnlocked = false;
}