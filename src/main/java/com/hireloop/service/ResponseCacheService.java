package com.hireloop.service;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

@Service
public class ResponseCacheService {

    private record CacheEntry(Object value, long expiresAtMillis) {}

    private final Map<String, CacheEntry> store = new ConcurrentHashMap<>();

    @SuppressWarnings("unchecked")
    public <T> T getOrCompute(String key, long ttlMillis, Supplier<T> loader) {
        long now = System.currentTimeMillis();
        CacheEntry existing = store.get(key);
        if (existing != null && existing.expiresAtMillis() > now) {
            return (T) existing.value();
        }
        T computed = loader.get();
        store.put(key, new CacheEntry(computed, now + ttlMillis));
        return computed;
    }

    public void evictPrefix(String prefix) {
        store.keySet().removeIf(k -> k.startsWith(prefix));
    }

    public void evictAll() {
        store.clear();
    }

    public int size() {
        return store.size();
    }
}
