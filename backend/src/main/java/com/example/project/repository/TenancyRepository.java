package com.example.project.repository;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.example.project.entity.RoomListing;
import com.example.project.entity.Tenancy;
import com.example.project.entity.TenancyStatus;
import com.example.project.entity.User;

public interface TenancyRepository extends JpaRepository<Tenancy, Long> {

    List<Tenancy> findByLandlordOrderByCreatedAtDesc(User landlord);

    List<Tenancy> findByTenantOrderByCreatedAtDesc(User tenant);

    boolean existsByListingAndStatus(RoomListing listing, TenancyStatus status);

    List<Tenancy> findByStatus(TenancyStatus status);
}
