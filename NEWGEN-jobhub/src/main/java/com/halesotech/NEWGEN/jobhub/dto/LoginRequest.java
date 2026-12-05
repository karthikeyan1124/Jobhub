package com.halesotech.NEWGEN.jobhub.dto;

import lombok.Data;

@Data
public class LoginRequest {
    private String email;
    private String password;
    private String portal; // Optional: STUDENT, EMPLOYER, HR, ADMIN
}
