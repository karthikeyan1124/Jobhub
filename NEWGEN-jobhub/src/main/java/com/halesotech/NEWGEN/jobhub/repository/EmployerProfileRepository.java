package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.EmployerProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface EmployerProfileRepository extends JpaRepository<EmployerProfile, Long> {
    @Override
    @EntityGraph(attributePaths = {"user"})
    List<EmployerProfile> findAll();

    @EntityGraph(attributePaths = {"user"})
    Optional<EmployerProfile> findByUser(User user);
}