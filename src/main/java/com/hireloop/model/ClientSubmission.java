package com.hireloop.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "client_submissions")
public class ClientSubmission {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String clientName = "Acme Corp";
    private String jobTitle = "Staff Founding Engineer";

    @Column(nullable = false)
    private String candidateSlug;

    private String candidateName;
    private Integer matchScore = 90;
    private String status = "SUBMITTED"; // SUBMITTED, CLIENT_APPROVED, INTERVIEW_REQUESTED, CHANGES_REQUESTED

    @Column(length = 2000)
    private String clientFeedback;

    private Instant submittedAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }
    public String getJobTitle() { return jobTitle; }
    public void setJobTitle(String jobTitle) { this.jobTitle = jobTitle; }
    public String getCandidateSlug() { return candidateSlug; }
    public void setCandidateSlug(String candidateSlug) { this.candidateSlug = candidateSlug; }
    public String getCandidateName() { return candidateName; }
    public void setCandidateName(String candidateName) { this.candidateName = candidateName; }
    public Integer getMatchScore() { return matchScore; }
    public void setMatchScore(Integer matchScore) { this.matchScore = matchScore; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getClientFeedback() { return clientFeedback; }
    public void setClientFeedback(String clientFeedback) { this.clientFeedback = clientFeedback; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
