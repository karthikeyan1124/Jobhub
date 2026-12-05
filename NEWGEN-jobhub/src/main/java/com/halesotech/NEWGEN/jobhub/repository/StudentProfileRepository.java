package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.StudentProfile;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface StudentProfileRepository extends JpaRepository<StudentProfile, Long> {
    @Override
    @EntityGraph(attributePaths = {"user"})
    List<StudentProfile> findAll();

    @EntityGraph(attributePaths = {"user"})
    Optional<StudentProfile> findByUser(User user);
}