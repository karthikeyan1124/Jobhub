package com.hireloop.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "saved_searches")
public class SavedSearch {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    private String query;
    private Integer minMatch = 80;
    private String location;
    private String talentPool;
    private Integer resultCount = 0;
    private Instant createdAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getQuery() { return query; }
    public void setQuery(String query) { this.query = query; }
    public Integer getMinMatch() { return minMatch; }
    public void setMinMatch(Integer minMatch) { this.minMatch = minMatch; }
    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }
    public String getTalentPool() { return talentPool; }
    public void setTalentPool(String talentPool) { this.talentPool = talentPool; }
    public Integer getResultCount() { return resultCount; }
    public void setResultCount(Integer resultCount) { this.resultCount = resultCount; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
