package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;
import java.time.LocalDate;

@Data
public class JobRequest {
    private String title;
    private String description;
    private String location;
    private String jobType;
    private String salary;
    private String experienceRequired;

    private String companyName;
    private String companyLogoUrl;
    private String qualification;
    private String specialization;
    private String skillsRequired;
    private Integer salaryMin;
    private Integer salaryMax;
    private String employmentType;
    private String workMode;
    private Boolean isInternship;
    private String category;
    private Integer experienceMinYears;
    private Integer experienceMaxYears;
    private LocalDate applicationDeadline;
    private String applyUrl;
}