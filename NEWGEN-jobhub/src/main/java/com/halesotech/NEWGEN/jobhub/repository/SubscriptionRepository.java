package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Subscription;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends JpaRepository<Subscription, Long> {
    @Override
    @EntityGraph(attributePaths = {"user"})
    List<Subscription> findAll();

    @EntityGraph(attributePaths = {"user"})
    List<Subscription> findByUserOrderByCreatedAtDesc(User user);

    @EntityGraph(attributePaths = {"user"})
    Optional<Subscription> findFirstByRazorpayOrderId(String razorpayOrderId);

    @EntityGraph(attributePaths = {"user"})
    List<Subscription> findByUserAndStatusOrderByCreatedAtDesc(User user, String status);
}
