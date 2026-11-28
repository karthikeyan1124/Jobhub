package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class StudentProfileUpdateRequest {
    private String mobileNumber;
    private String city;
    private String education;
    private String skills;
    private String experience;
}