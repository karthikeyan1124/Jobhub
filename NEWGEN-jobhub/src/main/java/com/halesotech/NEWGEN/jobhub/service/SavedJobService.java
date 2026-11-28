package com.halesotech.NEWGEN.jobhub.service;

import com.halesotech.NEWGEN.jobhub.entity.Job;
import com.halesotech.NEWGEN.jobhub.entity.SavedJob;
import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.repository.JobRepository;
import com.halesotech.NEWGEN.jobhub.repository.SavedJobRepository;
import com.halesotech.NEWGEN.jobhub.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class SavedJobService {

    private final SavedJobRepository savedJobRepository;
    private final JobRepository jobRepository;
    private final UserRepository userRepository;

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("User not found"));
    }

    public SavedJob saveJob(Long jobId) {
        User student = getCurrentUser();
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new RuntimeException("Job not found"));

        if (savedJobRepository.findByJobAndStudent(job, student).isPresent()) {
            throw new RuntimeException("Job is already saved.");
        }

        SavedJob savedJob = SavedJob.builder()
                .job(job)
                .student(student)
                .build();

        return savedJobRepository.save(savedJob);
    }

    public List<SavedJob> getMySavedJobs() {
        return savedJobRepository.findByStudent(getCurrentUser());
    }

    public String removeSavedJob(Long savedJobId) {
        User student = getCurrentUser();
        SavedJob savedJob = savedJobRepository.findById(savedJobId)
                .orElseThrow(() -> new RuntimeException("Saved job not found"));

        if (!savedJob.getStudent().getId().equals(student.getId())) {
            throw new RuntimeException("Not authorized.");
        }

        savedJobRepository.delete(savedJob);
        return "Job removed from saved list.";
    }
}