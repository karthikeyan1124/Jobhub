package com.halesotech.NEWGEN.jobhub.entity;

import com.fasterxml.jackson.annotation.JsonCreator;

public enum Role {
    STUDENT,
    HR,
    ADMIN;

    @JsonCreator
    public static Role fromString(String value) {
        if (value == null || value.isBlank()) {
            return STUDENT;
        }
        String norm = value.trim().toUpperCase();
        if ("CANDIDATE".equals(norm)) return STUDENT;
        if ("RECRUITER".equals(norm) || "EMPLOYER".equals(norm)) return HR;
        return Role.valueOf(norm);
    }
}
