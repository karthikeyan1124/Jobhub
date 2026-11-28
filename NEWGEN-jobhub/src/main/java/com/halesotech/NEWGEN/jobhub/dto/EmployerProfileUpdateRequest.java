package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class EmployerProfileUpdateRequest {
    private String companyName;
    private String companyWebsite;
    private String companyLocation;
    private String companyDescription;
}