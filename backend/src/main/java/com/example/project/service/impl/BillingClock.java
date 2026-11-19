package com.example.project.service.impl;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import com.example.project.exception.ResourceNotFoundException;

/**
 * "Today" for rent billing. Normally the real date in Vietnam. With {@code app.billing.test-clock=true} (local
 * development only) it can be moved forward so months of billing, due-date and overdue reminders can be tested
 * in minutes. The offset lives in memory: a restart puts the clock back to the real date, while bills created
 * for later months stay in the database.
 */
@Component
public class BillingClock {

    private static final long MAX_OFFSET_DAYS = 3 * 366;

    private final boolean testMode;
    private final AtomicLong offsetDays = new AtomicLong();

    public BillingClock(@Value("${app.billing.test-clock:false}") boolean testMode) {
        this.testMode = testMode;
    }

    public LocalDate today() {
        return LocalDate.now(RentBillingServiceImpl.VN_ZONE).plusDays(offsetDays.get());
    }

    public YearMonth currentMonth() {
        return YearMonth.from(today());
    }

    public Instant now() {
        return Instant.now().plus(Duration.ofDays(offsetDays.get()));
    }

    public boolean isTestMode() {
        return testMode;
    }

    public long offsetDays() {
        return offsetDays.get();
    }

    /** Moves the test clock forward; never before the real date and at most about three years ahead. */
    public synchronized void advance(int months, int days) {
        requireTestMode();
        LocalDate real = LocalDate.now(RentBillingServiceImpl.VN_ZONE);
        long offset = ChronoUnit.DAYS.between(real, today().plusMonths(months).plusDays(days));
        offsetDays.set(Math.max(0, Math.min(offset, MAX_OFFSET_DAYS)));
    }

    public void reset() {
        requireTestMode();
        offsetDays.set(0);
    }

    private void requireTestMode() {
        // Looks like any unknown URL when the test clock is off, as it is everywhere but on a developer's machine.
        if (!testMode) {
            throw new ResourceNotFoundException("Not found");
        }
    }
}
