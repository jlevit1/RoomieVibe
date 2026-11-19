package com.example.project.controller;

import java.time.LocalDate;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.example.project.exception.BadRequestException;
import com.example.project.service.impl.BillingClock;
import com.example.project.service.impl.RentBillReminderJob;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;

/**
 * Local testing of rent billing: moves the billing date forward and sends the reminders that come due on the new
 * date straight away. Every write answers 404 unless {@code app.billing.test-clock=true}.
 */
@RestController
@RequestMapping("/api/billing/test-clock")
@RequiredArgsConstructor
@Tag(name = "Rent billing test clock", description = "Chi dung khi chay local voi app.billing.test-clock=true")
public class BillingTestClockController {

    private final BillingClock clock;
    private final RentBillReminderJob reminderJob;

    public record TestClockResponse(boolean enabled, LocalDate today, long offsetDays, Integer remindersSent) {
    }

    @GetMapping
    public ResponseEntity<TestClockResponse> get() {
        return ResponseEntity.ok(state(null));
    }

    @PostMapping("/advance")
    @PreAuthorize("hasAnyRole('LANDLORD', 'ADMIN')")
    public ResponseEntity<TestClockResponse> advance(@RequestParam(defaultValue = "0") int months,
                                                     @RequestParam(defaultValue = "0") int days) {
        if (months < 0 || months > 12 || days < 0 || days > 60 || months + days == 0) {
            throw new BadRequestException("Chi tien tu 1 ngay den 12 thang moi lan");
        }
        clock.advance(months, days);
        return ResponseEntity.ok(state(reminderJob.sendReminders()));
    }

    @PostMapping("/reset")
    @PreAuthorize("hasAnyRole('LANDLORD', 'ADMIN')")
    public ResponseEntity<TestClockResponse> reset() {
        clock.reset();
        return ResponseEntity.ok(state(null));
    }

    private TestClockResponse state(Integer remindersSent) {
        return new TestClockResponse(clock.isTestMode(), clock.today(), clock.offsetDays(), remindersSent);
    }
}
