package com.hireloop.controller;

import com.hireloop.service.RealtimeEventService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;

@RestController
@RequestMapping("/api/events")
public class RealtimeController {

    private final RealtimeEventService eventService;

    public RealtimeController(RealtimeEventService eventService) {
        this.eventService = eventService;
    }

    @GetMapping(path = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        return eventService.subscribe();
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return Map.of("mode", "SSE_REALTIME", "subscribers", eventService.activeSubscribers(), "cost", "FREE");
    }
}
