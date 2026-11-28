package com.hireloop.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "candidate_settings")
public class CandidateSettings {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String userEmail;

    private boolean radarActive = true;
    private boolean blindDossier = true;
    private Boolean equityRequired = true;
    private Integer minSalary = 195000;

    @Column(length = 1000)
    private String preferredLocations = "Remote (Global),San Francisco / Bay Area (Hybrid),New York (Hybrid)";

    private String availability = "2 Weeks Notice (Active)";

    @Column(length = 1000)
    private String blockedDomains = "stripe.com,acme.dev";

    @Column(length = 1000)
    private String targetRoles = "Staff Systems Engineer,Founding Engineer,Principal Infrastructure Architect";

    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getUserEmail() { return userEmail; }
    public void setUserEmail(String userEmail) { this.userEmail = userEmail; }
    public boolean isRadarActive() { return radarActive; }
    public void setRadarActive(boolean radarActive) { this.radarActive = radarActive; }
    public boolean isBlindDossier() { return blindDossier; }
    public void setBlindDossier(boolean blindDossier) { this.blindDossier = blindDossier; }
    public Boolean getEquityRequired() { return equityRequired != null ? equityRequired : Boolean.TRUE; }
    public void setEquityRequired(Boolean equityRequired) { this.equityRequired = equityRequired; }
    public Integer getMinSalary() { return minSalary; }
    public void setMinSalary(Integer minSalary) { this.minSalary = minSalary; }
    public String getPreferredLocations() { return preferredLocations; }
    public void setPreferredLocations(String preferredLocations) { this.preferredLocations = preferredLocations; }
    public String getAvailability() { return availability; }
    public void setAvailability(String availability) { this.availability = availability; }
    public String getBlockedDomains() { return blockedDomains; }
    public void setBlockedDomains(String blockedDomains) { this.blockedDomains = blockedDomains; }
    public String getTargetRoles() { return targetRoles; }
    public void setTargetRoles(String targetRoles) { this.targetRoles = targetRoles; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
