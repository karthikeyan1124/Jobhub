package com.halesotech.NEWGEN.jobhub.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Component
public class GoogleTokenInfoVerifier implements GoogleTokenVerifier {

    private final RestClient restClient = RestClient.create();

    @Value("${google.client.id:}")
    private String googleClientId;

    @Override
    @SuppressWarnings("unchecked")
    public GoogleTokenClaims verify(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw new IllegalArgumentException("Google ID token is required.");
        }
        Map<String, Object> body;
        try {
            body = restClient.get()
                    .uri("https://oauth2.googleapis.com/tokeninfo?id_token={token}", idToken.trim())
                    .retrieve()
                    .body(Map.class);
        } catch (Exception ex) {
            throw new SecurityException("Invalid or expired Google ID token.");
        }
        if (body == null || body.get("email") == null) {
            throw new SecurityException("Google ID token missing email claim.");
        }
        String aud = body.get("aud") != null ? String.valueOf(body.get("aud")) : "";
        if (googleClientId != null && !googleClientId.isBlank() && !googleClientId.equals(aud)) {
            throw new SecurityException("Google ID token audience mismatch.");
        }
        String email = String.valueOf(body.get("email")).trim().toLowerCase();
        boolean verified = "true".equalsIgnoreCase(String.valueOf(body.get("email_verified")));
        String hd = body.get("hd") != null ? String.valueOf(body.get("hd")).trim().toLowerCase() : null;
        String name = body.get("name") != null ? String.valueOf(body.get("name")).trim() : null;
        return new GoogleTokenClaims(email, verified, hd, name, aud);
    }
}
