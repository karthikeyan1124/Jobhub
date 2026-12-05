package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.Subscription;
import com.halesotech.NEWGEN.jobhub.service.SubscriptionService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/subscriptions")
@RequiredArgsConstructor
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    @GetMapping("/plans")
    public ResponseEntity<List<SubscriptionService.PlanDef>> getPlans() {
        return ResponseEntity.ok(subscriptionService.getAllPlans());
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getMyStatus() {
        return ResponseEntity.ok(subscriptionService.getMySubscriptionStatus());
    }

    @PostMapping("/create-order")
    public ResponseEntity<Map<String, Object>> createOrder(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(subscriptionService.createOrder(body.get("planCode")));
    }

    @PostMapping("/verify")
    public ResponseEntity<Subscription> verifyPayment(@RequestBody Map<String, String> body) {
        return ResponseEntity.ok(subscriptionService.verifyAndActivatePayment(
                body.get("razorpayOrderId"),
                body.get("razorpayPaymentId"),
                body.get("razorpaySignature")
        ));
    }
}
