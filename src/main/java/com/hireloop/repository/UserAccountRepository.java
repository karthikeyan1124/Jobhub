package com.hireloop.repository;

import com.hireloop.model.UserAccount;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserAccountRepository extends JpaRepository<UserAccount, Long> {
    Optional<UserAccount> findByEmailIgnoreCase(String email);
    Optional<UserAccount> findBySlug(String slug);
    List<UserAccount> findByRoleOrderByMatchScoreDesc(String role);
}
