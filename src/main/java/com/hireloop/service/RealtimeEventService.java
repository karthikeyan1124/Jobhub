package com.hireloop.service;

import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@Service
public class RealtimeEventService {

    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();
    private final ExecutorService broadcastExecutor = Executors.newVirtualThreadPerTaskExecutor();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(0L);
        emitters.add(emitter);
        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));
        try {
            emitter.send(SseEmitter.event()
                    .name("connected")
                    .data(Objects.requireNonNull(Map.of("status", "LIVE", "timestamp", Instant.now().toString()))));
        } catch (IOException e) {
            emitters.remove(emitter);
        }
        return emitter;
    }

    public void publish(String topic, String summary) {
        if (emitters.isEmpty()) return;
        Map<String, Object> payload = Objects.requireNonNull(Map.of(
                "topic", topic,
                "summary", summary,
                "timestamp", Instant.now().toString()
        ));
        broadcastExecutor.execute(() -> {
            for (SseEmitter emitter : emitters) {
                try {
                    emitter.send(SseEmitter.event().name("update").data(Objects.requireNonNull(payload)));
                } catch (IOException e) {
                    emitters.remove(emitter);
                }
            }
        });
    }

    public int activeSubscribers() {
        return emitters.size();
    }
}
