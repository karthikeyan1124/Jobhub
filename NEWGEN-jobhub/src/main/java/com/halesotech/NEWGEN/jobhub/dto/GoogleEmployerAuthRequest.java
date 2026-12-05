package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class GoogleEmployerAuthRequest {
    private String idToken;
    private String companyName;
    private String gstin;
    private String website;
    private String designation;
}
