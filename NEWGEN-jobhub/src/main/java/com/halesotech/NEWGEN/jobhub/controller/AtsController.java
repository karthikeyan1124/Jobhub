package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.service.AiCareerService;
import com.halesotech.NEWGEN.jobhub.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/ats")
@RequiredArgsConstructor
public class AtsController {

    private final AiCareerService aiCareerService;
    private final PaymentService paymentService;

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> status() {
        return ResponseEntity.ok(paymentService.getMyEntitlements());
    }

    @PostMapping("/analyze")
    public ResponseEntity<Map<String, Object>> analyze(@RequestBody Map<String, String> body) {
        boolean unlocked = Boolean.TRUE.equals(paymentService.getMyEntitlements().get("atsUnlocked"));
        Map<String, Object> result = new LinkedHashMap<>(aiCareerService.analyzeResume(
                body.getOrDefault("targetRole", ""),
                body.getOrDefault("resumeText", ""),
                unlocked
        ));
        result.put("atsUnlocked", unlocked);
        return ResponseEntity.ok(result);
    }
}
