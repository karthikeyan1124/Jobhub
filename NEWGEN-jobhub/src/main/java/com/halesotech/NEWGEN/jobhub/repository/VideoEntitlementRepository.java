package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.User;
import com.halesotech.NEWGEN.jobhub.entity.VideoEntitlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface VideoEntitlementRepository extends JpaRepository<VideoEntitlement, Long> {
    List<VideoEntitlement> findByUser(User user);
    boolean existsByUserAndVideoKey(User user, String videoKey);
}
