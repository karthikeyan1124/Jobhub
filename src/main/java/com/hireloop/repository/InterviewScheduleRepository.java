package com.hireloop.repository;

import com.hireloop.model.InterviewSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InterviewScheduleRepository extends JpaRepository<InterviewSchedule, Long> {
    List<InterviewSchedule> findAllByOrderByCreatedAtDesc();
}
