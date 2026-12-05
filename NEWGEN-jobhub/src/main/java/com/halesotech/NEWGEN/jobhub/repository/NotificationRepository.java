package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.NotificationRecord;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NotificationRepository extends JpaRepository<NotificationRecord, Long> {
    @EntityGraph(attributePaths = {"user"})
    List<NotificationRecord> findByUserOrderByCreatedAtDesc(User user);
    long countByUserAndIsReadFalse(User user);
}
