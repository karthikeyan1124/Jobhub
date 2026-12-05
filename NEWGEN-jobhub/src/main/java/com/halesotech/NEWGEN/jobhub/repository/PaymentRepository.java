package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Payment;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    @EntityGraph(attributePaths = {"user"})
    Optional<Payment> findFirstByOrderId(String orderId);

    @EntityGraph(attributePaths = {"user"})
    List<Payment> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"user"})
    List<Payment> findByUserOrderByCreatedAtDesc(User user);
}
