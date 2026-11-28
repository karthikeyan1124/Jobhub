package com.hireloop.controller;

import com.hireloop.model.CandidateSettings;
import com.hireloop.repository.CandidateSettingsRepository;
import com.hireloop.service.AuthTokenService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;

@RestController
@RequestMapping("/api/settings")
public class SettingsController {

    private final CandidateSettingsRepository settingsRepo;
    private final AuthTokenService tokenService;

    public SettingsController(CandidateSettingsRepository settingsRepo, AuthTokenService tokenService) {
        this.settingsRepo = settingsRepo;
        this.tokenService = tokenService;
    }

    @GetMapping
    public ResponseEntity<CandidateSettings> getSettings(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        CandidateSettings s = settingsRepo.findByUserEmailIgnoreCase(email)
                .orElseGet(() -> settingsRepo.findByUserEmailIgnoreCase(AuthTokenService.DEFAULT_CANDIDATE_EMAIL)
                        .orElseGet(() -> {
                            CandidateSettings created = new CandidateSettings();
                            created.setUserEmail(email);
                            return settingsRepo.save(created);
                        }));
        return ResponseEntity.ok(s);
    }

    @PutMapping
    public ResponseEntity<CandidateSettings> updateSettings(@RequestBody CandidateSettings incoming,
                                                            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        String email = tokenService.resolveUserEmailOrDefault(authHeader);
        CandidateSettings s = settingsRepo.findByUserEmailIgnoreCase(email).orElseGet(() -> {
            CandidateSettings created = new CandidateSettings();
            created.setUserEmail(email);
            return created;
        });

        s.setRadarActive(incoming.isRadarActive());
        s.setBlindDossier(incoming.isBlindDossier());
        if (incoming.getEquityRequired() != null) s.setEquityRequired(incoming.getEquityRequired());
        if (incoming.getMinSalary() != null) s.setMinSalary(incoming.getMinSalary());
        if (incoming.getPreferredLocations() != null) s.setPreferredLocations(incoming.getPreferredLocations());
        if (incoming.getAvailability() != null) s.setAvailability(incoming.getAvailability());
        if (incoming.getBlockedDomains() != null) s.setBlockedDomains(incoming.getBlockedDomains());
        if (incoming.getTargetRoles() != null) s.setTargetRoles(incoming.getTargetRoles());
        s.setUpdatedAt(Instant.now());
        return ResponseEntity.ok(settingsRepo.save(s));
    }
}
