package com.hireloop.repository;

import com.hireloop.model.RoadmapMilestone;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RoadmapMilestoneRepository extends JpaRepository<RoadmapMilestone, Long> {
    List<RoadmapMilestone> findByUserEmailIgnoreCaseOrderBySortOrderAsc(String userEmail);
}
