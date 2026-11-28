package com.halesotech.NEWGEN.jobhub.dto;

import com.halesotech.NEWGEN.jobhub.entity.Role;
import lombok.Data;

@Data
public class RegisterRequest {
    private String fullName;
    private String email;
    private String password;
    private Role role; // STUDENT, HR, ADMIN
}