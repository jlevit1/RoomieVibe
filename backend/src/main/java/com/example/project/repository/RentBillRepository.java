package com.example.project.repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.example.project.entity.RentBill;
import com.example.project.entity.RentBillStatus;
import com.example.project.entity.Tenancy;

import jakarta.persistence.LockModeType;

public interface RentBillRepository extends JpaRepository<RentBill, Long> {

    List<RentBill> findByTenancyOrderByPeriodDescIdDesc(Tenancy tenancy);

    List<RentBill> findByTenancyInOrderByIssuedAtDesc(Collection<Tenancy> tenancies);

    boolean existsByTenancyAndPeriodAndStatusNot(Tenancy tenancy, String period, RentBillStatus status);

    /** Newest bill that still counts (not cancelled): its closing meter readings open the next bill. */
    Optional<RentBill> findFirstByTenancyAndStatusNotOrderByPeriodDescIdDesc(Tenancy tenancy, RentBillStatus status);

    // Row lock so a double-clicked "pay from wallet" can't charge the tenant twice.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM RentBill b WHERE b.id = :id")
    Optional<RentBill> findByIdForUpdate(@Param("id") Long id);

    List<RentBill> findByStatusAndDueDateAndDueSoonNotifiedFalse(RentBillStatus status, LocalDate dueDate);

    List<RentBill> findByStatusAndDueDateBeforeAndOverdueNotifiedFalse(RentBillStatus status, LocalDate date);
}
