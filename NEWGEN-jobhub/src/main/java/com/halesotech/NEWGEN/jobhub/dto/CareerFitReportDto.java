package com.halesotech.NEWGEN.jobhub.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CareerFitReportDto {
    private Long jobId;
    private String jobTitle;
    private String companyName;
    private int overallScore;
    private String fitLabel;
    private int qualificationScore;
    private int skillsScore;
    private int experienceScore;
    private int locationScore;
    private List<String> matchedSkills;
    private List<String> missingSkills;
    private List<String> strengths;
    private List<String> skillsToImprove;
    private List<String> recommendedImprovements;
    private Map<String, Object> breakdown;
}
