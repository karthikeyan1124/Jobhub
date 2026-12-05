package com.halesotech.NEWGEN.jobhub.config;

import com.halesotech.NEWGEN.jobhub.entity.*;
import com.halesotech.NEWGEN.jobhub.repository.*;
import com.halesotech.NEWGEN.jobhub.service.JobAggregationService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Configuration
@RequiredArgsConstructor
public class MarketplaceSeedConfig {

    private final JobRepository jobRepository;
    private final UserRepository userRepository;
    private final EmployerProfileRepository employerProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final JobAggregationService aggregationService;

    @Bean
    public CommandLineRunner seedIndianCareerMarketplace() {
        return args -> {
            if (jobRepository.count() > 0) {
                return;
            }

            User partnerHr = userRepository.findByEmail("hr.partner@newgenjobhub.in")
                    .orElseGet(() -> userRepository.save(User.builder()
                            .email("hr.partner@newgenjobhub.in")
                            .fullName("Priya Krishnan (Talent Partner)")
                            .password(passwordEncoder.encode(UUID.randomUUID().toString()))
                            .role(Role.HR)
                            .enabled(true)
                            .build()));

            if (employerProfileRepository.findByUser(partnerHr).isEmpty()) {
                employerProfileRepository.save(EmployerProfile.builder()
                        .user(partnerHr)
                        .companyName("NewGen Verified Campus Network")
                        .companyLocation("Chennai & Bengaluru")
                        .companyWebsite("https://newgenjobhub.in")
                        .companyDescription("Verified Indian graduate and early-career opportunities.")
                        .build());
            }

            List<Job> initialCatalog = List.of(
                    buildJob(partnerHr, "Junior Accountant (B.Com Fresher)", "FinEdge Solutions India",
                            "Chennai, Tamil Nadu", "Full-time", "Full-day", "Office", false,
                            "Finance & Accounting", "B.Com / M.Com", "Accounting & Finance",
                            "Tally Prime, GST, Excel, Accounting", "₹22,000/month", 20000, 26000,
                            "0-1 yrs", 0, 1, "Manage day-to-day bookkeeping, GST filing support, bank reconciliation, and Excel MIS reports for SME clients in Chennai.",
                            "Official Partner Program", true, 24),
                    buildJob(partnerHr, "Business Operations Trainee (BBA)", "ZestCart Commerce",
                            "Bengaluru, Karnataka", "Full-time", "Full-day", "Hybrid", false,
                            "Operations & Management", "BBA / Any Graduate", "Business Administration",
                            "Excel, Communication, CRM, Operations", "₹24,000/month", 20000, 28000,
                            "0-1 yrs", 0, 1, "Coordinate vendor onboarding, weekly inventory dashboards, and client retention workflows with the operations team.",
                            "Direct Employer", true, 30),
                    buildJob(partnerHr, "Paid Web Development Intern (BCA)", "PixelCraft Labs",
                            "Hyderabad, Telangana", "Internship", "Flexible schedule", "Hybrid", true,
                            "Software & IT", "BCA / B.Sc CS / B.Tech", "Computer Science",
                            "HTML, CSS, JavaScript, React, Git", "₹15,000/month", 12000, 18000,
                            "Fresher", 0, 0, "6-month paid internship building responsive interfaces in React & Tailwind with weekly mentorship from senior engineers.",
                            "Direct Employer", true, 18),
                    buildJob(partnerHr, "Customer Support Specialist (WFH)", "CloudDesk India",
                            "Remote (Pan India)", "Full-time", "Shift work", "Remote", false,
                            "Customer Support", "Any Graduate", "Communication",
                            "Communication, CRM, Email Etiquette, Excel", "₹21,000/month", 18000, 25000,
                            "0-2 yrs", 0, 2, "Assist SaaS business users via chat and email tickets from home. Structured paid training provided for fresh graduates.",
                            "Official Partner Program", true, 28),
                    buildJob(partnerHr, "Junior Java & Spring Boot Developer", "TechNova Systems",
                            "Chennai, Tamil Nadu", "Full-time", "Full-day", "Hybrid", false,
                            "Software & IT", "B.Tech / B.E / MCA / BCA", "Software Engineering",
                            "Java, Spring Boot, SQL, REST API, Git", "₹38,000/month", 32000, 45000,
                            "0-2 yrs", 0, 2, "Build and test Spring Boot REST APIs backed by MySQL. Ideal for fresh graduates with backend project portfolios.",
                            "Direct Employer", true, 25),
                    buildJob(partnerHr, "Junior UI/UX & Product Designer", "KalaStudio Digital",
                            "Pune, Maharashtra", "Full-time", "Flexible schedule", "Hybrid", false,
                            "Design & Creative", "Any Graduate / Design", "UI/UX Design",
                            "Figma, Wireframing, Prototyping, CSS", "₹32,000/month", 28000, 38000,
                            "1-3 yrs", 1, 3, "Design accessible mobile-first user journeys, component systems, and clean prototypes in Figma.",
                            "Direct Employer", true, 21),
                    buildJob(partnerHr, "Part-Time Social Media & Content Associate", "BrandBloom Media",
                            "Remote (College Friendly)", "Part-time", "Part-time", "Remote", false,
                            "Marketing & Content", "Any College Student / BBA", "Digital Marketing",
                            "Canva, Content Writing, Social Media, Analytics", "₹12,000/month", 10000, 15000,
                            "Fresher", 0, 0, "Flexible 4-hour evening/weekend schedule built for college students creating reels, copy, and campaign calendars.",
                            "Direct Employer", false, 16),
                    buildJob(partnerHr, "Junior Data Analyst (SQL & Excel)", "MetricPulse Analytics",
                            "Mumbai, Maharashtra", "Full-time", "Full-day", "Office", false,
                            "Data & Analytics", "B.Sc / B.Com / B.Tech / BCA", "Analytics",
                            "SQL, Excel, Python, Power BI, Data Analysis", "₹42,000/month", 35000, 48000,
                            "0-2 yrs", 0, 2, "Clean retail datasets, write SQL queries, and maintain interactive KPI dashboards for regional managers.",
                            "Official Partner Program", true, 27),
                    buildJob(partnerHr, "HR & Talent Coordination Trainee", "PeopleFirst Consulting",
                            "Coimbatore, Tamil Nadu", "Full-time", "Full-day", "Office", false,
                            "HR & Operations", "MBA / BBA", "Human Resources",
                            "Recruitment, Communication, Excel, HR Operations", "₹23,000/month", 20000, 27000,
                            "0-1 yrs", 0, 1, "Screen fresher profiles, schedule technical interviews, and manage onboarding documentation cleanly.",
                            "Direct Employer", true, 22)
            );

            jobRepository.saveAll(initialCatalog);
        };
    }

    private Job buildJob(User hr, String title, String company, String location, String jobType,
                         String empType, String workMode, boolean isInternship, String category,
                         String qual, String spec, String skills, String salaryText, int sMin, int sMax,
                         String expText, int expMin, int expMax, String desc, String source,
                         boolean verified, int daysValid) {
        return Job.builder()
                .title(title)
                .companyName(company)
                .location(location)
                .jobType(jobType)
                .employmentType(empType)
                .workMode(workMode)
                .isInternship(isInternship)
                .category(category)
                .qualification(qual)
                .specialization(spec)
                .skillsRequired(skills)
                .salary(salaryText)
                .salaryMin(sMin)
                .salaryMax(sMax)
                .experienceRequired(expText)
                .experienceMinYears(expMin)
                .experienceMaxYears(expMax)
                .description(desc)
                .applicationDeadline(LocalDate.now().plusDays(daysValid))
                .applyUrl("/applications.html")
                .sourceName(source)
                .dedupeHash(aggregationService.computeDedupeHash(title, company, location))
                .isVerifiedEmployer(verified)
                .isActive(true)
                .isApproved(true)
                .applicantCount(0)
                .employer(hr)
                .build();
    }
}
