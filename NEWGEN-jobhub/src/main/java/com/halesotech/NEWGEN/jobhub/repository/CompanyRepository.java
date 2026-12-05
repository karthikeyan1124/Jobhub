package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.Company;
import com.halesotech.NEWGEN.jobhub.entity.User;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CompanyRepository extends JpaRepository<Company, Long> {
    @Override
    @EntityGraph(attributePaths = {"user"})
    List<Company> findAll();

    @EntityGraph(attributePaths = {"user"})
    Optional<Company> findByUser(User user);
}
