package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class StudentProfileUpdateRequest {
    private String mobileNumber;
    private String city;
    private String education;
    private String qualification;
    private String specialization;
    private String skills;
    private String experience;
    private Integer experienceYears;
    private String preferredLocations;
    private Integer expectedSalary;
    private String workModePreference;
    private String targetRoles;
    private String resumeUrl;
}