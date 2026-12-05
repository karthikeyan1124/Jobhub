package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.StudentProfileRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class YouTubeLearningServiceTest {

    @Mock
    private JobRepository jobRepository;

    @Mock
    private StudentProfileRepository studentProfileRepository;

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private YouTubeLearningService youTubeLearningService;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void freelanceWriterReturnsEmptyForWritingAndExcludesGenericSkills() {
        Job writerJob = Job.builder()
                .id(66L)
                .title("Freelance Writer")
                .skillsRequired("Communication, Digital Tools, Role-Specific Skills, Writing")
                .description("Looking for a freelance writer for blog articles and content writing.")
                .build();
        when(jobRepository.findById(66L)).thenReturn(Optional.of(writerJob));

        Map<String, Object> result = youTubeLearningService.getRecommendationsForJob(66L);

        @SuppressWarnings("unchecked")
        List<String> requiredSkills = (List<String>) result.get("requiredSkills");
        @SuppressWarnings("unchecked")
        List<String> softSkills = (List<String>) result.get("softSkills");
        @SuppressWarnings("unchecked")
        Map<String, List<Map<String, Object>>> recs = (Map<String, List<Map<String, Object>>>) result.get("recommendationsBySkill");

        assertFalse(requiredSkills.contains("Communication"));
        assertFalse(requiredSkills.contains("Digital Tools"));
        assertTrue(softSkills.contains("Communication"));
        assertFalse(requiredSkills.isEmpty());
        assertTrue(recs.values().stream().allMatch(List::isEmpty));
    }

    @Test
    void javaAndJavaScriptDoNotCrossMatchInFallback() {
        Job javaJob = Job.builder()
                .id(42L)
                .title("Backend Java Engineer")
                .skillsRequired("Java, Spring Boot, MySQL")
                .description("Build REST APIs with Java, Spring Boot, and MySQL.")
                .build();
        when(jobRepository.findById(42L)).thenReturn(Optional.of(javaJob));

        Map<String, Object> result = youTubeLearningService.getRecommendationsForJob(42L);

        @SuppressWarnings("unchecked")
        Map<String, List<Map<String, Object>>> recs = (Map<String, List<Map<String, Object>>>) result.get("recommendationsBySkill");

        List<Map<String, Object>> javaVideos = recs.get("Java");
        assertEquals(1, javaVideos.size());
        assertEquals("Java Full Course for Beginners", javaVideos.get(0).get("title"));
        assertEquals("Spring Boot Tutorial | Full Course", recs.get("Spring Boot").get(0).get("title"));
        assertEquals("SQL Tutorial - Full Database Course for Beginners", recs.get("MySQL").get(0).get("title"));
    }

    @Test
    void studentExistingSkillsAreExcludedFromMissingRecommendations() {
        User student = User.builder().id(10L).email("student@newgen.test").build();
        StudentProfile profile = StudentProfile.builder().user(student).skills("Java, SQL").build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("student@newgen.test", "n/a", List.of())
        );
        when(userRepository.findByEmail("student@newgen.test")).thenReturn(Optional.of(student));
        when(studentProfileRepository.findByUser(student)).thenReturn(Optional.of(profile));

        Job javaJob = Job.builder()
                .id(42L)
                .title("Backend Java Engineer")
                .skillsRequired("Java, Spring Boot")
                .description("Java and Spring Boot backend.")
                .build();
        when(jobRepository.findById(42L)).thenReturn(Optional.of(javaJob));

        Map<String, Object> result = youTubeLearningService.getRecommendationsForJob(42L);

        @SuppressWarnings("unchecked")
        List<String> matchingSkills = (List<String>) result.get("matchingSkills");
        @SuppressWarnings("unchecked")
        List<String> missingSkills = (List<String>) result.get("missingSkills");
        @SuppressWarnings("unchecked")
        Map<String, List<Map<String, Object>>> recs = (Map<String, List<Map<String, Object>>>) result.get("recommendationsBySkill");

        assertTrue(matchingSkills.contains("Java"));
        assertFalse(missingSkills.contains("Java"));
        assertFalse(recs.containsKey("Java"));
        assertTrue(recs.containsKey("Spring Boot"));
    }

    @Test
    void crossJobCacheIsolationPreventsLeakageBetweenJobs() {
        Job reactJob = Job.builder()
                .id(62L)
                .title("Senior React Developer")
                .skillsRequired("React, JavaScript, HTML, CSS")
                .description("Frontend React and JavaScript.")
                .build();
        Job writerJob = Job.builder()
                .id(66L)
                .title("Freelance Writer")
                .skillsRequired("Content Writing, SEO")
                .description("Write SEO articles.")
                .build();

        when(jobRepository.findById(62L)).thenReturn(Optional.of(reactJob));
        when(jobRepository.findById(66L)).thenReturn(Optional.of(writerJob));

        Map<String, Object> reactResult = youTubeLearningService.getRecommendationsForJob(62L);
        Map<String, Object> writerResult = youTubeLearningService.getRecommendationsForJob(66L);

        assertEquals(62L, reactResult.get("jobId"));
        assertEquals(66L, writerResult.get("jobId"));

        @SuppressWarnings("unchecked")
        Map<String, List<Map<String, Object>>> reactRecs = (Map<String, List<Map<String, Object>>>) reactResult.get("recommendationsBySkill");
        @SuppressWarnings("unchecked")
        Map<String, List<Map<String, Object>>> writerRecs = (Map<String, List<Map<String, Object>>>) writerResult.get("recommendationsBySkill");

        assertTrue(reactRecs.containsKey("React"));
        assertFalse(writerRecs.containsKey("React"));
        assertTrue(writerRecs.containsKey("Content Writing"));
    }
}
