package com.halesotech.NEWGEN.jobhub.controller;

import com.halesotech.NEWGEN.jobhub.entity.ContactTicket;
import com.halesotech.NEWGEN.jobhub.repository.ContactTicketRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/support")
@RequiredArgsConstructor
public class SupportController {

    private final ContactTicketRepository contactTicketRepository;

    @PostMapping("/contact")
    public ResponseEntity<ContactTicket> submitContact(@RequestBody Map<String, String> body) {
        String name = body.getOrDefault("name", "").trim();
        String email = body.getOrDefault("email", "").trim();
        String subject = body.getOrDefault("subject", "").trim();
        String message = body.getOrDefault("message", "").trim();
        if (name.isBlank() || email.isBlank() || subject.isBlank() || message.isBlank()) {
            throw new IllegalArgumentException("Name, email, subject, and message are required.");
        }
        return ResponseEntity.ok(contactTicketRepository.save(ContactTicket.builder()
                .name(name)
                .email(email)
                .subject(subject)
                .message(message)
                .status("OPEN")
                .build()));
    }

    @GetMapping("/faqs")
    public ResponseEntity<List<Map<String, String>>> getFaqs() {
        return ResponseEntity.ok(List.of(
                Map.of("q", "Is searching and applying for jobs free?", "a", "Yes! Job discovery, basic CareerFit matching, Learn Before You Apply videos, and applying to jobs are 100% free."),
                Map.of("q", "How does CareerFit AI calculate my score?", "a", "It deterministically compares your profile's Qualification (25%), Skills (45%), Experience (15%), and Location/Work Mode (15%) against real job criteria so you see strengths and skill gaps clearly."),
                Map.of("q", "What is Learn Before You Apply?", "a", "Every job lists beginner-friendly tutorials for missing skills and interview prep videos before you apply, powered by YouTube Data API v3 or curated educational channels."),
                Map.of("q", "How do optional Pro tools & Razorpay payments work?", "a", "Individual AI tools start at ₹29-₹49 and Career Pro is ₹99/month. Access is activated only after server-side Razorpay signature verification.")
        ));
    }
}
