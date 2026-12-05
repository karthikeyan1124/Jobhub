package com.halesotech.NEWGEN.jobhub.security;

public interface GoogleTokenVerifier {

    GoogleTokenClaims verify(String idToken);

    record GoogleTokenClaims(
            String email,
            boolean emailVerified,
            String hostedDomain,
            String fullName,
            String audience
    ) {}
}
