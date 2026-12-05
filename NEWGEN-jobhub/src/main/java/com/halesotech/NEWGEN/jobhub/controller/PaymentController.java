package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final PaymentService paymentService;

    @PostMapping("/create-order")
    public ResponseEntity<Map<String, Object>> createOrder(@RequestBody Map<String, Object> body) {
        String purpose = body.get("purpose") != null ? String.valueOf(body.get("purpose")) : "";
        String referenceId = body.get("referenceId") != null ? String.valueOf(body.get("referenceId")) : null;
        return ResponseEntity.ok(paymentService.createOrder(purpose, referenceId));
    }

    @PostMapping("/verify-qr-demo")
    public ResponseEntity<Map<String, Object>> verifyQrDemo(@RequestBody Map<String, Object> body) {
        String orderId = body.get("orderId") != null ? String.valueOf(body.get("orderId")) : "";
        String utrReference = body.get("utrReference") != null ? String.valueOf(body.get("utrReference")) : "";
        return ResponseEntity.ok(paymentService.verifyQrDemo(orderId, utrReference));
    }

    @PostMapping("/verify-razorpay")
    public ResponseEntity<Map<String, Object>> verifyRazorpay(@RequestBody Map<String, Object> body) {
        String orderId = body.get("razorpayOrderId") != null ? String.valueOf(body.get("razorpayOrderId")) : "";
        String paymentId = body.get("razorpayPaymentId") != null ? String.valueOf(body.get("razorpayPaymentId")) : "";
        String signature = body.get("razorpaySignature") != null ? String.valueOf(body.get("razorpaySignature")) : "";
        return ResponseEntity.ok(paymentService.verifyRazorpay(orderId, paymentId, signature));
    }

    @GetMapping("/status/{orderId}")
    public ResponseEntity<Map<String, Object>> getOrderStatus(@PathVariable String orderId) {
        return ResponseEntity.ok(paymentService.getPaymentStatus(orderId));
    }

    @GetMapping("/entitlements")
    public ResponseEntity<Map<String, Object>> getEntitlements() {
        return ResponseEntity.ok(paymentService.getMyEntitlements());
    }
}
