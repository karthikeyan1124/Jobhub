# HireLoop Publishing & 1 Lakh (100,000) Concurrent Users Architecture Plan

## 1. What Is Already Built in This Repo
- **Java 21 Virtual Threads (`spring.threads.virtual.enabled=true`)**: Replaces fixed 200-thread blocking pools so each node handles thousands of concurrent HTTP & SSE connections with minimal RAM.
- **Non-Blocking Async SSE (`RealtimeEventService`)**: Broadcasts updates off request threads via `Executors.newVirtualThreadPerTaskExecutor()`.
- **HTTP GZIP Compression & HTTP/2 + Cache Headers**: Minimizes payload size and repeats.
- **Indexed JPA Entities**: Composite indexes on `user_accounts(email, slug, role, match_score)`, `job_listings(status, match_score)`, and `application_records(candidate_email, updated_at, stage)`.
- **Production Profile (`application-prod.properties`)**: Configured for external PostgreSQL + HikariCP pooling (`maximum-pool-size=50`) + Hibernate batching.
- **Container & Static Publishing Ready**: [Dockerfile](file:///e:/new%20gen%20project/Dockerfile) and [netlify.toml](file:///e:/new%20gen%20project/netlify.toml).

---

## 2. Target Topology for 100,000 (1 Lakh) Concurrent Users

```
100,000 Concurrent Users
   │
   ├──► Static HTML/CSS/JS (90%+ of traffic)
   │       └── Cloudflare / Netlify Edge CDN (Zero origin load, free tier / low cost)
   │
   └──► Dynamic API + SSE Traffic (/api/*)
           └── Load Balancer (Nginx / AWS ALB / Cloudflare LB, HTTP/2 + keepalive)
                 ├── Spring Boot Pod 1..N (Stateless, 2 vCPU / 4 GB RAM each, autoscaled)
                 ├── Redis Pub/Sub (Fan-out SSE events across all Spring Boot pods)
                 └── Managed PostgreSQL (Primary + Read Replicas + PgBouncer pooling)
```

### Capacity Math (Realistic Sizing)
1. **Static Offloading**: Serving `*.html` and `/js/hireloop-api.js` from Netlify/Cloudflare CDN removes ~85–90% of bandwidth and requests from Spring Boot.
2. **Spring Boot API Tier**:
   - With Java 21 virtual threads, a single `2 vCPU / 4 GB` container comfortably handles **5,000–10,000 concurrent keep-alive SSE/API connections**.
   - To absorb **100,000 concurrent users** (assuming ~15–20% active simultaneous API/SSE connections + burst headroom), run **6–12 autoscaled Spring Boot containers** behind an HTTP/2 Load Balancer.
3. **Database Tier (Replace Embedded H2 in Production)**:
   - H2 file mode is single-node only; for 1 lakh users, run **Managed PostgreSQL** (`SPRING_PROFILES_ACTIVE=prod`) with **PgBouncer** transaction pooling + **1–2 Read Replicas** for `GET /api/jobs` and `GET /api/recruiter/candidates`.
4. **Cross-Pod Real-Time Sync**:
   - Add **Redis Pub/Sub** (e.g., Upstash / Managed Redis) behind `RealtimeEventService.publish()` so an application submitted on Pod 1 broadcasts to recruiters connected on Pods 2..N in `< 5ms`.
5. **Rate Limiting & Caching**:
   - Cache `GET /api/jobs` and `GET /api/recruiter/analytics` in Redis / Caffeine for 5–15 seconds (`@Cacheable`) so 100k users refreshing dashboards hit memory instead of PostgreSQL.

---

## 3. Fast Publishing Steps

### Option A: Split Publishing (Recommended — Fastest & Lowest Cost)
1. **Frontend on Netlify** (`netlify.toml` is already configured):
   - Drop or push the workspace to Netlify (`https://newgen-springbootproject.netlify.app/`).
2. **Backend on Railway / Render / Fly.io / AWS ECS**:
   - Deploy using the included `Dockerfile` with environment variables:
     - `SPRING_PROFILES_ACTIVE=prod`
     - `DATABASE_URL=jdbc:postgresql://<host>:5432/<db>`
     - `PGUSER=<user>`
     - `PGPASSWORD=<password>`
     - `HIRELOOP_AUTH_SECRET=<strong-random-64-char-secret>`
   - Add `pom.xml` PostgreSQL driver (`org.postgresql:postgresql`) when building online for prod.
3. **Connect Frontend to Backend**:
   - Uncomment the `/api/*` proxy redirect in `netlify.toml` pointing to your deployed backend URL, or set `window.HIRELOOP_API_BASE` in `hireloop-api.js`.

### Option B: Single-Container Full-Stack Deploy
Run anywhere with Docker:
```bash
docker build -t hireloop-fullstack .
docker run -p 8080:8080 -e HIRELOOP_AUTH_SECRET=change-me hireloop-fullstack
```

---

## 4. Load-Testing Checklist Before Launch
- Verify P95 API latency `< 100ms` under simulated load (using `k6` or `Gatling` ramping to 10k → 50k → 100k virtual users).
- Confirm `/api/events/stream` reconnects cleanly and HikariCP active connections stay below 80% of `maximum-pool-size`.
- Rotate `HIRELOOP_AUTH_SECRET` and disable H2 console (`spring.h2.console.enabled=false` is already set in `application-prod.properties`).
