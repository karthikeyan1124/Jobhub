package com.hireloop.config;

import com.hireloop.model.*;
import com.hireloop.repository.*;
import com.hireloop.service.AuthTokenService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Objects;

@Component
public class SeedDataRunner implements CommandLineRunner {

    private final UserAccountRepository userRepo;
    private final JobListingRepository jobRepo;
    private final ApplicationRecordRepository appRepo;
    private final ResumeProfileRepository resumeRepo;
    private final CandidateSettingsRepository settingsRepo;
    private final DossierNoteRepository noteRepo;
    private final RoadmapMilestoneRepository roadmapRepo;
    private final EvaluationScorecardRepository scorecardRepo;
    private final SavedSearchRepository savedSearchRepo;
    private final ClientSubmissionRepository clientSubRepo;
    private final InterviewScheduleRepository interviewRepo;
    private final AuthTokenService tokenService;

    public SeedDataRunner(UserAccountRepository userRepo,
                          JobListingRepository jobRepo,
                          ApplicationRecordRepository appRepo,
                          ResumeProfileRepository resumeRepo,
                          CandidateSettingsRepository settingsRepo,
                          DossierNoteRepository noteRepo,
                          RoadmapMilestoneRepository roadmapRepo,
                          EvaluationScorecardRepository scorecardRepo,
                          SavedSearchRepository savedSearchRepo,
                          ClientSubmissionRepository clientSubRepo,
                          InterviewScheduleRepository interviewRepo,
                          AuthTokenService tokenService) {
        this.userRepo = userRepo;
        this.jobRepo = jobRepo;
        this.appRepo = appRepo;
        this.resumeRepo = resumeRepo;
        this.settingsRepo = settingsRepo;
        this.noteRepo = noteRepo;
        this.roadmapRepo = roadmapRepo;
        this.scorecardRepo = scorecardRepo;
        this.savedSearchRepo = savedSearchRepo;
        this.clientSubRepo = clientSubRepo;
        this.interviewRepo = interviewRepo;
        this.tokenService = tokenService;
    }

    @Override
    public void run(String... args) {
        if (userRepo.count() == 0) {
            seedUsers();
        }
        if (jobRepo.count() == 0) {
            seedJobs();
        }
        if (appRepo.count() == 0) {
            seedApplications();
        }
        if (resumeRepo.count() == 0) {
            seedResume();
        }
        if (settingsRepo.count() == 0) {
            seedSettings();
        }
        if (noteRepo.count() == 0) {
            seedNotes();
        }
        if (roadmapRepo.count() == 0) {
            seedRoadmap();
        }
        if (scorecardRepo.count() == 0) {
            seedScorecards();
        }
        if (savedSearchRepo.count() == 0) {
            seedSavedSearches();
        }
        if (clientSubRepo.count() == 0) {
            seedClientSubmissions();
        }
        if (interviewRepo.count() == 0) {
            seedInterviews();
        }
    }

    private void seedUsers() {
        String defaultHash = tokenService.hashPassword("hireloop123");

        UserAccount alex = new UserAccount();
        alex.setFullName("Alex Chen");
        alex.setEmail("alex@hireloop.dev");
        alex.setPasswordHash(defaultHash);
        alex.setRole("CANDIDATE");
        alex.setSlug("alex-chen");
        alex.setTitle("Staff Distributed Systems Engineer");
        alex.setLocation("San Francisco, CA");
        alex.setGithubUrl("https://github.com/alexchen");
        alex.setLinkedinUrl("https://linkedin.com/in/alexchen");
        alex.setWebsiteUrl("https://alexchen.dev");
        alex.setSummary("Staff systems engineer with 8+ years building sub-16ms CRDT sync engines, Rust microservices, and high-throughput PostgreSQL pipelines.");
        alex.setSkills("Rust,TypeScript,Distributed Systems,CRDTs,PostgreSQL,Java,Spring Boot,Kubernetes");
        alex.setMatchScore(96);
        alex.setExperienceYears(8);
        alex.setTalentPool("Founding Staff");
        alex.setSource("New Gen Job Hub Network");
        alex.setShortlisted(true);

        UserAccount maya = new UserAccount();
        maya.setFullName("Maya Lin");
        maya.setEmail("maya@hireloop.dev");
        maya.setPasswordHash(defaultHash);
        maya.setRole("CANDIDATE");
        maya.setSlug("maya-lin");
        maya.setTitle("Senior Backend Architect");
        maya.setLocation("Seattle, WA (Remote)");
        maya.setSkills("Java,Spring Boot,Kafka,PostgreSQL,Go,Kubernetes");
        maya.setMatchScore(94);
        maya.setExperienceYears(7);
        maya.setTalentPool("Backend & Distributed");
        maya.setSource("Direct Inbound");

        UserAccount david = new UserAccount();
        david.setFullName("David Park");
        david.setEmail("david@hireloop.dev");
        david.setPasswordHash(defaultHash);
        david.setRole("CANDIDATE");
        david.setSlug("david-park");
        david.setTitle("Staff Frontend & Sync Engineer");
        david.setLocation("New York, NY");
        david.setSkills("TypeScript,React,WebAssembly,CRDTs,IndexedDB");
        david.setMatchScore(91);
        david.setExperienceYears(6);
        david.setTalentPool("Frontend & Sync");
        david.setSource("GitHub Sourcing");

        UserAccount priya = new UserAccount();
        priya.setFullName("Priya Nair");
        priya.setEmail("priya@hireloop.dev");
        priya.setPasswordHash(defaultHash);
        priya.setRole("CANDIDATE");
        priya.setSlug("priya-nair");
        priya.setTitle("ML Platform Engineer");
        priya.setLocation("Austin, TX (Remote)");
        priya.setSkills("Python,PyTorch,Rust,CUDA,Distributed Systems,Kubernetes");
        priya.setMatchScore(89);
        priya.setExperienceYears(5);
        priya.setTalentPool("ML & AI");
        priya.setSource("Referral");

        UserAccount recruiter = new UserAccount();
        recruiter.setFullName("Jordan Vance");
        recruiter.setEmail("recruiter@hireloop.dev");
        recruiter.setPasswordHash(defaultHash);
        recruiter.setRole("RECRUITER");
        recruiter.setSlug("jordan-vance");
        recruiter.setTitle("Head of Technical Recruiting @ Acme Corp");
        recruiter.setLocation("San Francisco, CA");

        userRepo.saveAll(Objects.requireNonNull(List.of(alex, maya, david, priya, recruiter)));
    }

    private void seedJobs() {
        jobRepo.saveAll(Objects.requireNonNull(List.of(
                makeJob("Staff Founding Engineer", "Linear", "San Francisco / Remote", "Hybrid", "$210k - $275k", 94,
                        "Lead the local-first sync engine, sub-16ms optimistic mutations, and zero-downtime Postgres storage architecture.",
                        "Rust,TypeScript,Distributed Systems,CRDTs,PostgreSQL"),
                makeJob("Senior Backend Engineer (Java / Spring Boot)", "Stripe", "San Francisco, CA", "Hybrid", "$195k - $250k", 92,
                        "Build fault-tolerant ledger and payment orchestration services in Java 21, Spring Boot, and Kafka.",
                        "Java,Spring Boot,PostgreSQL,Kafka,Distributed Systems"),
                makeJob("Staff Frontend Systems Engineer", "Vercel", "Remote (Global)", "Remote", "$200k - $260k", 90,
                        "Architect high-velocity developer workflows, streaming compilers, and edge runtime dashboards.",
                        "TypeScript,React,WebAssembly,Next.js,Edge"),
                makeJob("ML Platform & Inference Engineer", "Anthropic", "San Francisco, CA", "On-site", "$230k - $310k", 88,
                        "Scale distributed inference clusters, low-latency scheduling, and observability pipelines.",
                        "Python,Rust,Kubernetes,Distributed Systems,CUDA"),
                makeJob("Principal Infrastructure Engineer", "Figma", "New York, NY", "Hybrid", "$215k - $280k", 87,
                        "Own multiplayer document synchronization, WebSocket sharding, and global state replication.",
                        "Rust,TypeScript,CRDTs,WebSockets,C++")
        )));
    }

    private JobListing makeJob(String title, String company, String loc, String mode, String salary, int score, String desc, String skills) {
        JobListing job = new JobListing();
        job.setTitle(title);
        job.setCompany(company);
        job.setLocation(loc);
        job.setWorkMode(mode);
        job.setSalaryRange(salary);
        job.setMatchScore(score);
        job.setDescription(desc);
        job.setRequirements("5+ years production systems experience; strong ownership and architectural rigor.");
        job.setSkills(skills);
        job.setStatus("OPEN");
        job.setRecruiterEmail("recruiter@hireloop.dev");
        return job;
    }

    private void seedApplications() {
        appRepo.saveAll(Objects.requireNonNull(List.of(
                makeApp("Staff Founding Engineer", "Linear", "San Francisco / Remote", "$210k - $275k", "INTERVIEW", 94, "Technical screen scheduled with Staff Sync team."),
                makeApp("Senior Backend Engineer", "Stripe", "San Francisco, CA", "$195k - $250k", "UNDER_REVIEW", 92, "Resume passed ATS parsing at 98%."),
                makeApp("Staff Frontend Systems Engineer", "Vercel", "Remote", "$200k - $260k", "OFFER", 90, "Compensation review and benefits package ready."),
                makeApp("Principal Infrastructure Engineer", "Figma", "New York, NY", "$215k - $280k", "APPLIED", 87, "Submitted via New Gen Job Hub 1-Click Easy Apply."),
                makeApp("Platform Architect", "Retool", "San Francisco, CA", "$185k - $230k", "ARCHIVED", 83, "Role filled internally.")
        )));
    }

    private ApplicationRecord makeApp(String title, String company, String loc, String salary, String stage, int score, String notes) {
        ApplicationRecord a = new ApplicationRecord();
        a.setCandidateEmail(AuthTokenService.DEFAULT_CANDIDATE_EMAIL);
        a.setCandidateName("Alex Chen");
        a.setJobTitle(title);
        a.setCompany(company);
        a.setLocation(loc);
        a.setSalaryRange(salary);
        a.setStage(stage);
        a.setMatchScore(score);
        a.setNotes(notes);
        return a;
    }

    private void seedResume() {
        ResumeProfile r = new ResumeProfile();
        r.setUserEmail(AuthTokenService.DEFAULT_CANDIDATE_EMAIL);
        r.setFullName("Alex Chen");
        r.setTitle("Staff Distributed Systems Engineer");
        r.setEmail("alex@hireloop.dev");
        r.setLocation("San Francisco, CA");
        r.setGithubUrl("github.com/alexchen");
        r.setLinkedinUrl("linkedin.com/in/alexchen");
        r.setWebsiteUrl("alexchen.dev");
        r.setSummary("Systems-focused Staff Engineer specializing in sub-16ms CRDT sync engines, Spring Boot & Rust microservices, and high-throughput event pipelines.");
        r.setExperienceJson("[{\"role\":\"Staff Software Engineer\",\"company\":\"SyncFlow\",\"period\":\"2022 - Present\",\"bullets\":[\"Reduced p99 sync latency by 64% across 1.2M concurrent sessions using Rust & CRDT delta compression.\",\"Architected multi-region PostgreSQL + Kafka replication with 99.99% uptime.\"]}]");
        r.setSkillsJson("[\"Rust\",\"TypeScript\",\"Java 21\",\"Spring Boot\",\"Distributed Systems\",\"CRDTs\",\"PostgreSQL\",\"Kubernetes\"]");
        r.setAtsScore(92);
        resumeRepo.save(r);
    }

    private void seedSettings() {
        CandidateSettings s = new CandidateSettings();
        s.setUserEmail(AuthTokenService.DEFAULT_CANDIDATE_EMAIL);
        settingsRepo.save(s);
    }

    private void seedNotes() {
        DossierNote n = new DossierNote();
        n.setCandidateSlug("alex-chen");
        n.setAuthorName("Jordan Vance");
        n.setAuthorRole("Recruiting Lead");
        n.setContent("Strong CRDT benchmark results and production Rust + Spring Boot background. Recommended for fast-track technical screen.");
        noteRepo.save(n);
    }

    private void seedRoadmap() {
        roadmapRepo.saveAll(Objects.requireNonNull(List.of(
                makeMilestone("Distributed Consensus & Raft Patterns", "Architecture", "Master leader election, log replication, and split-brain prevention.", "COMPLETED", 100, 6, 1),
                makeMilestone("CRDT Delta-State Synchronization", "Sync Engines", "Implement conflict-free replicated state for local-first web apps.", "IN_PROGRESS", 68, 8, 2),
                makeMilestone("Spring Boot 3 Virtual Threads & Native Observability", "Backend Systems", "Optimize high-concurrency Java 21 microservices with Micrometer.", "IN_PROGRESS", 45, 5, 3),
                makeMilestone("Staff System Design Mock & Tradeoff Defense", "Interview Prep", "Complete 3 timed 45-minute architecture walkthroughs.", "UPCOMING", 10, 4, 4)
        )));
    }

    private RoadmapMilestone makeMilestone(String title, String cat, String desc, String status, int pct, int hrs, int order) {
        RoadmapMilestone m = new RoadmapMilestone();
        m.setUserEmail(AuthTokenService.DEFAULT_CANDIDATE_EMAIL);
        m.setTitle(title);
        m.setCategory(cat);
        m.setDescription(desc);
        m.setStatus(status);
        m.setProgressPercent(pct);
        m.setEstimatedHours(hrs);
        m.setSortOrder(order);
        return m;
    }

    private void seedScorecards() {
        EvaluationScorecard s1 = new EvaluationScorecard();
        s1.setCandidateSlug("alex-chen");
        s1.setJobTitle("Staff Founding Engineer");
        s1.setReviewerName("Jordan Vance");
        s1.setTechnicalScore(5);
        s1.setSystemDesignScore(5);
        s1.setCommunicationScore(5);
        s1.setRecommendation("STRONG_HIRE");
        s1.setSummary("Exceptional distributed systems depth and crisp CRDT latency tradeoff breakdown.");

        EvaluationScorecard s2 = new EvaluationScorecard();
        s2.setCandidateSlug("maya-lin");
        s2.setJobTitle("Senior Backend Engineer (Java / Spring Boot)");
        s2.setReviewerName("Jordan Vance");
        s2.setTechnicalScore(5);
        s2.setSystemDesignScore(4);
        s2.setCommunicationScore(5);
        s2.setRecommendation("HIRE");
        s2.setSummary("Strong Java 21 + Kafka production experience and clear API ownership.");

        scorecardRepo.saveAll(Objects.requireNonNull(List.of(s1, s2)));
    }

    private void seedSavedSearches() {
        SavedSearch q1 = new SavedSearch();
        q1.setName("Rust / CRDT Staff Engineers");
        q1.setQuery("CRDT");
        q1.setMinMatch(90);
        q1.setTalentPool("ALL");
        q1.setResultCount(2);

        SavedSearch q2 = new SavedSearch();
        q2.setName("Remote Java & Spring Boot");
        q2.setQuery("Spring Boot");
        q2.setMinMatch(85);
        q2.setLocation("Remote");
        q2.setTalentPool("Backend & Distributed");
        q2.setResultCount(1);

        savedSearchRepo.saveAll(Objects.requireNonNull(List.of(q1, q2)));
    }

    private void seedClientSubmissions() {
        ClientSubmission c1 = new ClientSubmission();
        c1.setClientName("Linear");
        c1.setJobTitle("Staff Founding Engineer");
        c1.setCandidateSlug("alex-chen");
        c1.setCandidateName("Alex Chen");
        c1.setMatchScore(96);
        c1.setStatus("CLIENT_APPROVED");
        c1.setClientFeedback("Love the CRDT sync benchmarks — fast-track to Staff panel.");

        clientSubRepo.save(c1);
    }

    private void seedInterviews() {
        InterviewSchedule i1 = new InterviewSchedule();
        i1.setCandidateSlug("alex-chen");
        i1.setCandidateName("Alex Chen");
        i1.setCandidateEmail("alex@hireloop.dev");
        i1.setJobTitle("Staff Founding Engineer");
        i1.setInterviewType("Technical Screen");
        i1.setScheduledDate("2026-12-01");
        i1.setScheduledTime("10:00 AM PT");
        i1.setNotes("Self-scheduled via New Gen Job Hub slot link.");
        i1.setStatus("SCHEDULED");

        interviewRepo.save(i1);
    }
}
