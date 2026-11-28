package com.hireloop.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "evaluation_scorecards")
public class EvaluationScorecard {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String candidateSlug;

    private String jobTitle = "Staff Founding Engineer";
    private String reviewerName = "Jordan Vance";
    private Integer technicalScore = 5;
    private Integer systemDesignScore = 5;
    private Integer communicationScore = 4;
    private String recommendation = "STRONG_HIRE"; // STRONG_HIRE, HIRE, HOLD, NO_HIRE

    @Column(length = 2000)
    private String summary;

    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getCandidateSlug() { return candidateSlug; }
    public void setCandidateSlug(String candidateSlug) { this.candidateSlug = candidateSlug; }
    public String getJobTitle() { return jobTitle; }
    public void setJobTitle(String jobTitle) { this.jobTitle = jobTitle; }
    public String getReviewerName() { return reviewerName; }
    public void setReviewerName(String reviewerName) { this.reviewerName = reviewerName; }
    public Integer getTechnicalScore() { return technicalScore; }
    public void setTechnicalScore(Integer technicalScore) { this.technicalScore = technicalScore; }
    public Integer getSystemDesignScore() { return systemDesignScore; }
    public void setSystemDesignScore(Integer systemDesignScore) { this.systemDesignScore = systemDesignScore; }
    public Integer getCommunicationScore() { return communicationScore; }
    public void setCommunicationScore(Integer communicationScore) { this.communicationScore = communicationScore; }
    public String getRecommendation() { return recommendation; }
    public void setRecommendation(String recommendation) { this.recommendation = recommendation; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
