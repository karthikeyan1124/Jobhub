package com.halesotech.NEWGEN.jobhub.repository;

import com.halesotech.NEWGEN.jobhub.entity.ContactTicket;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ContactTicketRepository extends JpaRepository<ContactTicket, Long> {
    List<ContactTicket> findAllByOrderByCreatedAtDesc();
}
