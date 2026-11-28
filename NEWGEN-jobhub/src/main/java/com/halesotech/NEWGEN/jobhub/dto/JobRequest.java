package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class JobRequest {
    private String title;
    private String description;
    private String location;
    private String jobType;
    private String salary;
    private String experienceRequired;
}