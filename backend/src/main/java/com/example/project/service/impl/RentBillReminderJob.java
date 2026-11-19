package com.example.project.service.impl;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.List;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.entity.NotificationType;
import com.example.project.entity.RentBill;
import com.example.project.entity.RentBillStatus;
import com.example.project.entity.Tenancy;
import com.example.project.entity.TenancyStatus;
import com.example.project.repository.RentBillRepository;
import com.example.project.repository.TenancyRepository;
import com.example.project.service.NotificationService;
import com.example.project.service.NotificationService.Mail;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Hourly, each reminder once: the landlord on billing day, the tenant the day before a bill is due, and both the
 * day after it is overdue. Hourly rather than daily so a restart around the scheduled time never skips a day.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RentBillReminderJob {

    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final TenancyRepository tenancyRepository;
    private final RentBillRepository billRepository;
    private final NotificationService notificationService;
    private final BillingClock clock;

    @Scheduled(initialDelay = 3 * 60 * 1000, fixedDelay = 60 * 60 * 1000)
    @Transactional
    public int sendReminders() {
        LocalDate today = clock.today();
        int sent = remindLandlordsToBill(today) + remindDueTomorrow(today) + remindOverdue(today);
        if (sent > 0) {
            log.info("Sent {} rent bill reminder(s)", sent);
        }
        return sent;
    }

    private int remindLandlordsToBill(LocalDate today) {
        String period = YearMonth.from(today).toString();
        int sent = 0;
        for (Tenancy t : tenancyRepository.findByStatus(TenancyStatus.ACTIVE)) {
            boolean due = today.getDayOfMonth() >= t.getBillingDay()
                    && !YearMonth.from(t.getStartDate()).isAfter(YearMonth.from(today))
                    && !period.equals(t.getBillingReminderSentFor())
                    && !billRepository.existsByTenancyAndPeriodAndStatusNot(t, period, RentBillStatus.CANCELLED);
            if (!due) {
                continue;
            }
            notificationService.notifyWithMail(t.getLandlord(), NotificationType.RENT_BILLING_DUE,
                    "Đến kỳ chốt tiền " + RentBillingServiceImpl.periodText(period) + " phòng "
                            + RentBillingServiceImpl.quoted(t.getRoomLabel()) + ". Nhập chỉ số điện nước để gửi hóa đơn.",
                    "/billing",
                    new Mail("Đến kỳ lập hóa đơn tiền phòng",
                            List.of("Phòng: " + RentBillingServiceImpl.quoted(t.getRoomLabel()),
                                    "Người thuê: " + t.getTenant().getFullName(),
                                    "Kỳ: " + RentBillingServiceImpl.periodText(period),
                                    "Chỉ cần nhập chỉ số công tơ, hệ thống tự tính tiền theo giá đã công bố."),
                            "Lập hóa đơn"));
            t.setBillingReminderSentFor(period);
            sent++;
        }
        return sent;
    }

    private int remindDueTomorrow(LocalDate today) {
        List<RentBill> bills = billRepository.findByStatusAndDueDateAndDueSoonNotifiedFalse(RentBillStatus.UNPAID,
                today.plusDays(1));
        for (RentBill bill : bills) {
            notificationService.notifyWithMail(bill.getTenancy().getTenant(), NotificationType.RENT_BILL_DUE_SOON,
                    "Hóa đơn " + RentBillingServiceImpl.periodText(bill.getPeriod()) + " (" + Formats.money(bill.getTotal())
                            + ") đến hạn ngày mai", "/bills/" + bill.getId(),
                    new Mail("Hóa đơn tiền phòng đến hạn ngày mai", RentBillingServiceImpl.billLines(bill), "Thanh toán ngay"));
            bill.setDueSoonNotified(true);
        }
        return bills.size();
    }

    private int remindOverdue(LocalDate today) {
        List<RentBill> bills = billRepository.findByStatusAndDueDateBeforeAndOverdueNotifiedFalse(RentBillStatus.UNPAID, today);
        for (RentBill bill : bills) {
            Tenancy t = bill.getTenancy();
            String what = "Hóa đơn " + RentBillingServiceImpl.periodText(bill.getPeriod()) + " phòng "
                    + RentBillingServiceImpl.quoted(t.getRoomLabel()) + " (" + Formats.money(bill.getTotal())
                    + ") đã quá hạn từ " + DATE.format(bill.getDueDate());
            notificationService.notifyWithMail(t.getTenant(), NotificationType.RENT_BILL_OVERDUE, what,
                    "/bills/" + bill.getId(),
                    new Mail("Hóa đơn tiền phòng đã quá hạn", RentBillingServiceImpl.billLines(bill), "Thanh toán ngay"));
            notificationService.notify(t.getLandlord(), NotificationType.RENT_BILL_OVERDUE,
                    what + ", người thuê " + t.getTenant().getFullName() + " chưa trả.", "/billing");
            bill.setOverdueNotified(true);
        }
        return bills.size();
    }
}
