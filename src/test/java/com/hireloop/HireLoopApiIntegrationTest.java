package com.hireloop;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Objects;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class HireLoopApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void healthAndSeededDataAreAvailable() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/jobs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").exists());

        mockMvc.perform(get("/api/recruiter/candidates"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].fullName").exists());
    }

    @Test
    void registerLoginAndCreateJobAndApplicationFlow() throws Exception {
        String email = "testuser_" + System.currentTimeMillis() + "@hireloop.dev";
        String registerBody = """
                {"fullName":"Test Developer","email":"%s","password":"secret123","role":"CANDIDATE"}
                """.formatted(email);

        MvcResult regResult = mockMvc.perform(post("/api/auth/register")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content(Objects.requireNonNull(registerBody)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email))
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regResult.getResponse().getContentAsString());
        String token = regJson.get("token").asText();

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.email").value(email));

        String jobBody = """
                {"title":"Principal Java Engineer","company":"NewGen Labs","salaryRange":"$200k - $250k","skills":"Java,Spring Boot"}
                """;
        MvcResult jobResult = mockMvc.perform(post("/api/jobs")
                        .header("Authorization", "Bearer " + token)
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content(jobBody))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andReturn();

        long jobId = objectMapper.readTree(jobResult.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(post("/api/applications")
                        .header("Authorization", "Bearer " + token)
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"jobId\":" + jobId + ",\"pitchText\":\"Excited to build Spring Boot systems.\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.jobTitle").value("Principal Java Engineer"));
    }

    @Test
    void resumeSettingsAndRoadmapEndpointsPersist() throws Exception {
        mockMvc.perform(post("/api/resume/apply-tuner")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"fixesCount\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SYNCED_TO_MASTER"));

        mockMvc.perform(put("/api/settings")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"radarActive\":true,\"blindDossier\":false,\"equityRequired\":false,\"minSalary\":210000,\"preferredLocations\":\"Remote (Global)\",\"availability\":\"Immediately Available\",\"blockedDomains\":\"oldcorp.com\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.minSalary").value(210000))
                .andExpect(jsonPath("$.availability").value("Immediately Available"))
                .andExpect(jsonPath("$.equityRequired").value(false));

        mockMvc.perform(get("/api/roadmap"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").exists());

        mockMvc.perform(get("/recruiters"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/recruiter-home.html"));

        mockMvc.perform(get("/api/recruiter/interviews"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/jobs/generate-jd")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"title\":\"Staff Java Architect\",\"company\":\"Acme\",\"skills\":\"Java 21,Spring Boot\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.atsReadiness").value(97));

        mockMvc.perform(post("/api/recruiter/candidates/import")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"candidates\":[{\"fullName\":\"Duplicate Alex\",\"email\":\"alex@hireloop.dev\"},{\"fullName\":\"New Rec\",\"email\":\"newrec_" + System.currentTimeMillis() + "@hireloop.dev\",\"title\":\"Backend Dev\"}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.importedCount").value(1))
                .andExpect(jsonPath("$.duplicateCount").value(1));

        mockMvc.perform(post("/api/recruiter/candidates/alex-chen/scorecards")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"technicalScore\":5,\"systemDesignScore\":5,\"communicationScore\":5,\"recommendation\":\"STRONG_HIRE\",\"summary\":\"Great\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.recommendation").value("STRONG_HIRE"));

        mockMvc.perform(get("/api/recruiter/shortlist-digest"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.shortlistedCount").isNumber());

        // Tool 1: Saved Searches
        mockMvc.perform(post("/api/recruiter/saved-searches")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"name\":\"Java Staff\",\"query\":\"Java\",\"minMatch\":85}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.resultCount").isNumber());

        // Tool 3: Resume Parser
        mockMvc.perform(post("/api/recruiter/candidates/parse-resume")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"rawText\":\"Liam Chen\\nSenior Java Engineer\\nliam_" + System.currentTimeMillis() + "@parsed.dev\\nRemote Spring Boot & Kafka\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.importedCount").value(1));

        // Tool 6: Client Portal Submission + Feedback
        MvcResult cpRes = mockMvc.perform(post("/api/recruiter/client-portal/submit")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"clientName\":\"Vercel\",\"jobTitle\":\"Staff Frontend\",\"candidateSlug\":\"david-park\"}"))
                .andExpect(status().isCreated())
                .andReturn();
        long subId = objectMapper.readTree(cpRes.getResponse().getContentAsString()).get("id").asLong();
        mockMvc.perform(patch("/api/recruiter/client-portal/" + subId + "/feedback")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"status\":\"CLIENT_APPROVED\",\"clientFeedback\":\"Great portfolio\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLIENT_APPROVED"));

        // Tool 7: Analytics Report
        mockMvc.perform(get("/api/recruiter/analytics"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pipelineByStage").exists())
                .andExpect(jsonPath("$.sourceBreakdown").exists())
                .andExpect(jsonPath("$.teamReport").exists());

        mockMvc.perform(get("/api/events/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("SSE_REALTIME"))
                .andExpect(jsonPath("$.cost").value("FREE"));

        mockMvc.perform(get("/cover-letter"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/cover-letter.html"));

        mockMvc.perform(get("/pricing"))
                .andExpect(status().isOk())
                .andExpect(forwardedUrl("/pricing.html"));

        mockMvc.perform(post("/api/resume/cover-letter")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"company\":\"Stripe\",\"role\":\"Senior Platform Engineer\",\"tone\":\"Confident\",\"useResume\":true,\"usePortfolio\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT_READY"))
                .andExpect(jsonPath("$.draft").isNotEmpty());

        mockMvc.perform(post("/api/assistant/chat")
                        .contentType(Objects.requireNonNull(MediaType.APPLICATION_JSON))
                        .content("{\"message\":\"Help me write a cover letter\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").isNotEmpty())
                .andExpect(jsonPath("$.suggestedHref").value("cover-letter.html"));
    }
}
