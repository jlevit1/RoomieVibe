package com.example.project.service.impl;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.example.project.dto.request.BankAccountRequest;
import com.example.project.dto.request.CreateTenancyRequest;
import com.example.project.dto.request.IssueRentBillRequest;
import com.example.project.dto.response.BankAccountResponse;
import com.example.project.dto.response.RentBillResponse;
import com.example.project.dto.response.TenancyResponse;
import com.example.project.entity.Conversation;
import com.example.project.entity.ListingRental;
import com.example.project.entity.ListingStatus;
import com.example.project.entity.NotificationType;
import com.example.project.entity.RentBill;
import com.example.project.entity.RentBillStatus;
import com.example.project.entity.RentPaymentMethod;
import com.example.project.entity.RoomListing;
import com.example.project.entity.Tenancy;
import com.example.project.entity.TenancyStatus;
import com.example.project.entity.User;
import com.example.project.entity.WalletTransactionType;
import com.example.project.entity.WaterPriceUnit;
import com.example.project.exception.BadRequestException;
import com.example.project.exception.ForbiddenException;
import com.example.project.exception.ResourceNotFoundException;
import com.example.project.repository.ConversationRepository;
import com.example.project.repository.ListingRentalRepository;
import com.example.project.repository.RentBillRepository;
import com.example.project.repository.RoomListingRepository;
import com.example.project.repository.TenancyRepository;
import com.example.project.repository.UserRepository;
import com.example.project.service.NotificationService;
import com.example.project.service.NotificationService.Mail;
import com.example.project.service.RentBillingService;
import com.example.project.service.WalletService;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class RentBillingServiceImpl implements RentBillingService {

    static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    // Hard caps against typos (13450 instead of 1345): a rented room uses ~50-500 kWh and ~3-20 m³ a month.
    // The bill form already warns above 1,000 kWh / 100 m³.
    private static final int MAX_MONTHLY_KWH = 3_000;
    private static final int MAX_MONTHLY_M3 = 300;
    private static final int MAX_BILLABLE_MONTHS = 12;
    private static final String BILL_NOT_FOUND = "Khong tim thay hoa don";
    private static final String TENANCY_NOT_FOUND = "Khong tim thay phong dang cho thue";

    private final TenancyRepository tenancyRepository;
    private final RentBillRepository billRepository;
    private final RoomListingRepository listingRepository;
    private final UserRepository userRepository;
    private final ConversationRepository conversationRepository;
    private final ListingRentalRepository listingRentalRepository;
    private final WalletService walletService;
    private final NotificationService notificationService;
    private final BillingClock clock;

    // ---------- Bank account ----------

    @Override
    public BankAccountResponse getBankAccount(String landlordEmail) {
        return bankOf(findUser(landlordEmail));
    }

    @Override
    @Transactional
    public BankAccountResponse updateBankAccount(String landlordEmail, BankAccountRequest request) {
        User landlord = findUser(landlordEmail);
        landlord.setBankBin(request.getBankBin());
        landlord.setBankAccountNumber(request.getBankAccountNumber().trim());
        // VietQR and bank apps show the holder's name without diacritics, in capitals.
        landlord.setBankAccountName(plainUpper(request.getBankAccountName()));
        userRepository.save(landlord);
        return bankOf(landlord);
    }

    // ---------- Tenancies ----------

    @Override
    @Transactional
    public TenancyResponse createTenancy(String landlordEmail, CreateTenancyRequest request) {
        User landlord = findUser(landlordEmail);
        RoomListing listing = listingRepository.findById(request.getListingId())
                .orElseThrow(() -> new ResourceNotFoundException("Khong tim thay tin dang"));
        if (!listing.getLandlord().getId().equals(landlord.getId())) {
            throw new ForbiddenException("Ban khong co quyen thao tac tren tin dang nay");
        }
        if (listing.getStatus() != ListingStatus.HIEN_THI && listing.getStatus() != ListingStatus.DA_CHO_THUE) {
            throw new BadRequestException("Chi thu tien duoc voi tin dang dang hien thi hoac da cho thue");
        }
        if (tenancyRepository.existsByListingAndStatus(listing, TenancyStatus.ACTIVE)) {
            throw new BadRequestException("Phong nay dang co nguoi thue tren he thong, ket thuc truoc khi them nguoi moi");
        }
        // Only someone who contacted the landlord about this room can be billed for it.
        User tenant = conversationRepository.findByListingOrderByCreatedAtDesc(listing).stream()
                .map(Conversation::getRenter)
                .filter(renter -> renter.getId().equals(request.getTenantId()))
                .findFirst()
                .orElseThrow(() -> new BadRequestException("Nguoi thue phai la nguoi da nhan tin ve tin dang nay"));

        request.setInternetFee(orZero(request.getInternetFee()));
        request.setServiceFee(orZero(request.getServiceFee()));
        request.setParkingFee(orZero(request.getParkingFee()));
        // No parking fee means there is nothing to count vehicles for.
        request.setVehicles(request.getParkingFee().signum() == 0 || request.getVehicles() == null ? 0 : request.getVehicles());
        checkNotAbovePublished(listing, request);
        LocalDate today = clock.today();
        if (request.getStartDate().isAfter(today.plusMonths(2)) || request.getStartDate().isBefore(today.minusYears(1))) {
            throw new BadRequestException("Ngay bat dau thue khong hop le");
        }

        Tenancy tenancy = tenancyRepository.save(Tenancy.builder()
                .listing(listing)
                .roomLabel(listing.getTitle())
                .landlord(landlord)
                .tenant(tenant)
                .monthlyRent(request.getMonthlyRent())
                .electricityPrice(request.getElectricityPrice())
                .waterPrice(request.getWaterPrice())
                .waterPriceUnit(request.getWaterPriceUnit())
                .internetFee(request.getInternetFee())
                .serviceFee(request.getServiceFee())
                .parkingFee(request.getParkingFee())
                .occupants(request.getOccupants())
                .vehicles(request.getVehicles())
                .billingDay(request.getBillingDay())
                .paymentDueDays(request.getPaymentDueDays())
                .startDate(request.getStartDate())
                .electricityStartReading(request.getElectricityStartReading())
                .waterStartReading(request.getWaterPriceUnit() == WaterPriceUnit.PER_M3 ? request.getWaterStartReading() : null)
                .status(TenancyStatus.ACTIVE)
                .build());

        // Same effects as "Đã cho thuê": hidden from search, and the tenant may review the room.
        if (!listingRentalRepository.existsByListingAndTenant(listing, tenant)) {
            listingRentalRepository.save(ListingRental.builder().listing(listing).tenant(tenant).build());
        }
        if (listing.getStatus() == ListingStatus.HIEN_THI) {
            listing.setStatus(ListingStatus.DA_CHO_THUE);
            listingRepository.save(listing);
        }

        String room = quoted(tenancy.getRoomLabel());
        notificationService.notifyWithMail(tenant, NotificationType.TENANCY_STARTED,
                landlord.getFullName() + " đã thêm bạn làm người thuê phòng " + room
                        + ". Hóa đơn hằng tháng sẽ gửi qua RoomieVibe.", "/bills",
                new Mail("Bạn đã được thêm làm người thuê phòng",
                        List.of("Phòng: " + room, "Chủ nhà: " + landlord.getFullName(),
                                "Tiền phòng: " + Formats.money(tenancy.getMonthlyRent()) + "/tháng",
                                "Điện: " + Formats.money(tenancy.getElectricityPrice()) + "/kWh",
                                "Nước: " + waterPriceText(tenancy.getWaterPrice(), tenancy.getWaterPriceUnit()),
                                "Chốt tiền ngày " + tenancy.getBillingDay() + " hằng tháng, hạn trả "
                                        + tenancy.getPaymentDueDays() + " ngày sau khi có hóa đơn."),
                        "Xem hóa đơn"));
        return toResponse(tenancy, List.of());
    }

    @Override
    @Transactional
    public TenancyResponse endTenancy(String landlordEmail, Long tenancyId) {
        Tenancy tenancy = ownedTenancy(landlordEmail, tenancyId);
        if (tenancy.getStatus() != TenancyStatus.ACTIVE) {
            throw new BadRequestException("Hop dong thue nay da ket thuc");
        }
        tenancy.setStatus(TenancyStatus.ENDED);
        tenancy.setEndedAt(clock.now());
        tenancyRepository.save(tenancy);
        notificationService.notify(tenancy.getTenant(), NotificationType.TENANCY_ENDED,
                "Chủ nhà đã kết thúc thu tiền phòng " + quoted(tenancy.getRoomLabel())
                        + " trên RoomieVibe. Các hóa đơn chưa trả vẫn thanh toán được.", "/bills");
        return toResponse(tenancy, billRepository.findByTenancyOrderByPeriodDescIdDesc(tenancy));
    }

    @Override
    @Transactional(readOnly = true)
    public List<TenancyResponse> getLandlordTenancies(String landlordEmail) {
        return withBills(tenancyRepository.findByLandlordOrderByCreatedAtDesc(findUser(landlordEmail)));
    }

    @Override
    @Transactional(readOnly = true)
    public List<TenancyResponse> getTenantTenancies(String tenantEmail) {
        return withBills(tenancyRepository.findByTenantOrderByCreatedAtDesc(findUser(tenantEmail)));
    }

    private List<TenancyResponse> withBills(List<Tenancy> tenancies) {
        if (tenancies.isEmpty()) {
            return List.of();
        }
        Map<Long, List<RentBill>> bills = billRepository.findByTenancyInOrderByIssuedAtDesc(tenancies).stream()
                .collect(Collectors.groupingBy(b -> b.getTenancy().getId()));
        return tenancies.stream()
                .map(t -> toResponse(t, bills.getOrDefault(t.getId(), List.of())))
                .toList();
    }

    // ---------- Bills ----------

    @Override
    @Transactional
    public RentBillResponse issueBill(String landlordEmail, Long tenancyId, IssueRentBillRequest request) {
        Tenancy tenancy = ownedTenancy(landlordEmail, tenancyId);
        if (tenancy.getStatus() != TenancyStatus.ACTIVE) {
            throw new BadRequestException("Hop dong thue da ket thuc, khong lap hoa don moi duoc");
        }
        LocalDate today = clock.today();
        YearMonth current = YearMonth.from(today);
        YearMonth period = request.getPeriod() == null ? current : YearMonth.parse(request.getPeriod());
        if (period.isAfter(current)) {
            throw new BadRequestException("Chua den ky hoa don nay");
        }
        if (period.isBefore(YearMonth.from(tenancy.getStartDate()))) {
            throw new BadRequestException("Ky hoa don truoc ngay bat dau thue");
        }
        if (billRepository.existsByTenancyAndPeriodAndStatusNot(tenancy, period.toString(), RentBillStatus.CANCELLED)) {
            throw new BadRequestException("Thang nay da co hoa don, huy hoa don cu neu can lap lai");
        }
        RentBill previous = billRepository
                .findFirstByTenancyAndStatusNotOrderByPeriodDescIdDesc(tenancy, RentBillStatus.CANCELLED)
                .orElse(null);
        if (previous != null && !period.isAfter(YearMonth.parse(previous.getPeriod()))) {
            throw new BadRequestException("Da co hoa don cua thang sau, khong lap hoa don cho thang cu hon duoc");
        }

        Integer electricityFrom = previous != null ? previous.getElectricityTo() : tenancy.getElectricityStartReading();
        Meter electricity = meter("dien", "kWh", electricityFrom, request.getElectricityTo(), request.getElectricityUsage(),
                MAX_MONTHLY_KWH);
        BigDecimal electricityAmount = tenancy.getElectricityPrice().multiply(BigDecimal.valueOf(electricity.usage()));

        int occupants = request.getOccupants() != null ? request.getOccupants() : tenancy.getOccupants();
        if (occupants != tenancy.getOccupants()) {
            tenancy.setOccupants(occupants);
            tenancyRepository.save(tenancy);
        }

        Meter water = null;
        BigDecimal waterAmount;
        if (tenancy.getWaterPriceUnit() == WaterPriceUnit.PER_M3) {
            Integer waterFrom = previous != null ? previous.getWaterTo() : tenancy.getWaterStartReading();
            water = meter("nuoc", "m3", waterFrom, request.getWaterTo(), request.getWaterUsage(), MAX_MONTHLY_M3);
            waterAmount = tenancy.getWaterPrice().multiply(BigDecimal.valueOf(water.usage()));
        } else {
            waterAmount = tenancy.getWaterPrice().multiply(BigDecimal.valueOf(occupants));
        }

        BigDecimal extraAmount = request.getExtraAmount() == null || request.getExtraAmount().signum() == 0
                ? null : request.getExtraAmount();
        String extraLabel = request.getExtraLabel() == null ? null : request.getExtraLabel().trim();
        if (extraAmount != null && (extraLabel == null || extraLabel.isEmpty())) {
            throw new BadRequestException("Vui long ghi ten khoan khac");
        }
        BigDecimal parkingAmount = tenancy.getParkingFee().multiply(BigDecimal.valueOf(tenancy.getVehicles()));
        BigDecimal total = tenancy.getMonthlyRent().add(electricityAmount).add(waterAmount)
                .add(tenancy.getInternetFee()).add(tenancy.getServiceFee()).add(parkingAmount)
                .add(extraAmount == null ? BigDecimal.ZERO : extraAmount);

        RentBill bill = billRepository.save(RentBill.builder()
                .tenancy(tenancy)
                .period(period.toString())
                .rent(tenancy.getMonthlyRent())
                .electricityPrice(tenancy.getElectricityPrice())
                .electricityFrom(electricity.from())
                .electricityTo(electricity.to())
                .electricityUsage(electricity.usage())
                .electricityAmount(electricityAmount)
                .waterPrice(tenancy.getWaterPrice())
                .waterPriceUnit(tenancy.getWaterPriceUnit())
                .waterFrom(water == null ? null : water.from())
                .waterTo(water == null ? null : water.to())
                .waterUsage(water == null ? null : water.usage())
                .waterAmount(waterAmount)
                .internetFee(tenancy.getInternetFee())
                .serviceFee(tenancy.getServiceFee())
                .parkingAmount(parkingAmount)
                .occupants(occupants)
                .extraLabel(extraAmount == null ? null : extraLabel)
                .extraAmount(extraAmount)
                .total(total)
                .note(request.getNote() == null || request.getNote().isBlank() ? null : request.getNote().trim())
                .status(RentBillStatus.UNPAID)
                .dueDate(today.plusDays(tenancy.getPaymentDueDays()))
                .issuedAt(clock.now())
                .build());

        notificationService.notifyWithMail(tenancy.getTenant(), NotificationType.RENT_BILL_ISSUED,
                "Hóa đơn " + periodText(bill.getPeriod()) + " phòng " + quoted(tenancy.getRoomLabel()) + ": "
                        + Formats.money(total) + ", hạn " + DATE.format(bill.getDueDate()),
                "/bills/" + bill.getId(),
                new Mail("Hóa đơn tiền phòng " + periodText(bill.getPeriod()), billLines(bill), "Xem và thanh toán"));
        return toResponse(bill);
    }

    @Override
    @Transactional(readOnly = true)
    public RentBillResponse getBill(String email, Long billId) {
        RentBill bill = billRepository.findById(billId).orElseThrow(() -> new ResourceNotFoundException(BILL_NOT_FOUND));
        User user = findUser(email);
        Tenancy tenancy = bill.getTenancy();
        if (!tenancy.getTenant().getId().equals(user.getId()) && !tenancy.getLandlord().getId().equals(user.getId())) {
            throw new ForbiddenException("Ban khong co quyen xem hoa don nay");
        }
        return toResponse(bill);
    }

    @Override
    @Transactional
    public RentBillResponse payWithWallet(String tenantEmail, Long billId) {
        RentBill bill = lockedBillOfTenant(tenantEmail, billId);
        if (bill.getStatus() == RentBillStatus.TRANSFER_REPORTED) {
            throw new BadRequestException("Ban da bao chuyen khoan cho hoa don nay, dang cho chu nha xac nhan");
        }
        requireStatus(bill, RentBillStatus.UNPAID);
        Tenancy tenancy = bill.getTenancy();

        walletService.debit(tenancy.getTenant(), bill.getTotal(), WalletTransactionType.THANH_TOAN_TIEN_PHONG);
        walletService.credit(tenancy.getLandlord(), bill.getTotal(), WalletTransactionType.NHAN_TIEN_PHONG);
        markPaid(bill, RentPaymentMethod.WALLET);

        notificationService.notifyWithMail(tenancy.getLandlord(), NotificationType.RENT_BILL_PAID,
                tenancy.getTenant().getFullName() + " đã trả " + Formats.money(bill.getTotal()) + " hóa đơn "
                        + periodText(bill.getPeriod()) + " qua ví, tiền đã vào ví của bạn", "/billing",
                new Mail("Người thuê đã thanh toán hóa đơn " + periodText(bill.getPeriod()),
                        List.of("Phòng: " + quoted(tenancy.getRoomLabel()), "Người thuê: " + tenancy.getTenant().getFullName(),
                                "Số tiền: " + Formats.money(bill.getTotal()), "Hình thức: ví RoomieVibe (đã cộng vào ví của bạn)"),
                        "Xem thu tiền phòng"));
        notificationService.emailOnly(tenancy.getTenant(),
                "Bạn đã thanh toán hóa đơn " + periodText(bill.getPeriod()) + " bằng ví RoomieVibe.", "/bills/" + bill.getId(),
                new Mail("Biên nhận tiền phòng " + periodText(bill.getPeriod()), receiptLines(bill), "Xem hóa đơn"));
        return toResponse(bill);
    }

    @Override
    @Transactional
    public RentBillResponse reportTransfer(String tenantEmail, Long billId) {
        RentBill bill = lockedBillOfTenant(tenantEmail, billId);
        requireStatus(bill, RentBillStatus.UNPAID);
        Tenancy tenancy = bill.getTenancy();
        if (tenancy.getLandlord().getBankAccountNumber() == null) {
            throw new BadRequestException("Chu nha chua cai dat tai khoan ngan hang, hay thanh toan bang vi");
        }
        bill.setStatus(RentBillStatus.TRANSFER_REPORTED);
        bill.setTransferReportedAt(clock.now());
        billRepository.save(bill);

        notificationService.notifyWithMail(tenancy.getLandlord(), NotificationType.RENT_TRANSFER_REPORTED,
                tenancy.getTenant().getFullName() + " báo đã chuyển khoản " + Formats.money(bill.getTotal())
                        + " (nội dung " + bill.transferContent() + "). Kiểm tra tài khoản rồi xác nhận.", "/billing",
                new Mail("Người thuê báo đã chuyển khoản tiền phòng",
                        List.of("Phòng: " + quoted(tenancy.getRoomLabel()), "Kỳ: " + periodText(bill.getPeriod()),
                                "Số tiền: " + Formats.money(bill.getTotal()), "Nội dung chuyển khoản: " + bill.transferContent(),
                                "Khi thấy tiền về tài khoản, bấm \"Đã nhận tiền\" để gửi biên nhận cho người thuê."),
                        "Xác nhận đã nhận"));
        return toResponse(bill);
    }

    @Override
    @Transactional
    public RentBillResponse confirmPaid(String landlordEmail, Long billId, RentPaymentMethod method) {
        RentBill bill = lockedBillOfLandlord(landlordEmail, billId);
        if (bill.getStatus() != RentBillStatus.UNPAID && bill.getStatus() != RentBillStatus.TRANSFER_REPORTED) {
            throw new BadRequestException("Hoa don nay khong o trang thai cho thanh toan");
        }
        RentPaymentMethod paidBy = bill.getStatus() == RentBillStatus.TRANSFER_REPORTED || method == null
                || method == RentPaymentMethod.WALLET ? RentPaymentMethod.BANK_TRANSFER : method;
        markPaid(bill, paidBy);

        Tenancy tenancy = bill.getTenancy();
        notificationService.notifyWithMail(tenancy.getTenant(), NotificationType.RENT_BILL_PAID,
                "Chủ nhà đã xác nhận nhận " + Formats.money(bill.getTotal()) + " tiền phòng " + periodText(bill.getPeriod()),
                "/bills/" + bill.getId(),
                new Mail("Biên nhận tiền phòng " + periodText(bill.getPeriod()), receiptLines(bill), "Xem hóa đơn"));
        return toResponse(bill);
    }

    @Override
    @Transactional
    public RentBillResponse transferNotReceived(String landlordEmail, Long billId) {
        RentBill bill = lockedBillOfLandlord(landlordEmail, billId);
        requireStatus(bill, RentBillStatus.TRANSFER_REPORTED);
        bill.setStatus(RentBillStatus.UNPAID);
        bill.setTransferReportedAt(null);
        billRepository.save(bill);

        Tenancy tenancy = bill.getTenancy();
        notificationService.notifyWithMail(tenancy.getTenant(), NotificationType.RENT_TRANSFER_NOT_RECEIVED,
                "Chủ nhà chưa nhận được tiền chuyển khoản hóa đơn " + periodText(bill.getPeriod())
                        + ". Kiểm tra lại giao dịch hoặc nhắn tin cho chủ nhà.", "/bills/" + bill.getId(),
                new Mail("Chủ nhà chưa nhận được tiền phòng " + periodText(bill.getPeriod()),
                        List.of("Phòng: " + quoted(tenancy.getRoomLabel()), "Số tiền: " + Formats.money(bill.getTotal()),
                                "Nội dung chuyển khoản cần ghi: " + bill.transferContent(),
                                "Nếu bạn đã chuyển, hãy gửi ảnh giao dịch cho chủ nhà qua tin nhắn."),
                        "Xem hóa đơn"));
        return toResponse(bill);
    }

    @Override
    @Transactional
    public RentBillResponse cancelBill(String landlordEmail, Long billId) {
        RentBill bill = lockedBillOfLandlord(landlordEmail, billId);
        if (bill.getStatus() == RentBillStatus.TRANSFER_REPORTED) {
            throw new BadRequestException("Nguoi thue da bao chuyen khoan, kiem tra tai khoan truoc khi huy");
        }
        requireStatus(bill, RentBillStatus.UNPAID);
        bill.setStatus(RentBillStatus.CANCELLED);
        bill.setCancelledAt(clock.now());
        billRepository.save(bill);
        notificationService.notify(bill.getTenancy().getTenant(), NotificationType.RENT_BILL_CANCELLED,
                "Chủ nhà đã hủy hóa đơn " + periodText(bill.getPeriod()) + " phòng " + quoted(bill.getTenancy().getRoomLabel())
                        + ", bạn không cần trả hóa đơn này.", "/bills/" + bill.getId());
        return toResponse(bill);
    }

    // ---------- Helpers ----------

    /** One meter on a bill. from/to are null when only the amount used is known. */
    private record Meter(Integer from, Integer to, int usage) {
    }

    /**
     * Reads a meter from either the amount used or the new reading. With no earlier reading to start from, only the
     * amount used can be given; with one, the amount used also advances the reading so the next month continues.
     */
    private static Meter meter(String what, String unit, Integer from, Integer to, Integer usage, int max) {
        if (usage != null) {
            if (usage > max) {
                throw new BadRequestException("So " + what + " tieu thu qua lon, kiem tra lai");
            }
            return new Meter(from, from == null ? null : from + usage, usage);
        }
        if (to == null) {
            throw new BadRequestException("Vui long nhap so " + unit + " " + what + " da dung hoac chi so moi");
        }
        if (from == null) {
            throw new BadRequestException("Chua co chi so " + what + " dau ky, hay nhap so " + unit + " da dung");
        }
        if (to < from) {
            throw new BadRequestException("Chi so " + what + " moi phai lon hon hoac bang chi so cu (" + from + ")");
        }
        if (to - from > max) {
            throw new BadRequestException("So " + what + " tieu thu qua lon, kiem tra lai chi so");
        }
        return new Meter(from, to, to - from);
    }

    private static BigDecimal orZero(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    private void markPaid(RentBill bill, RentPaymentMethod method) {
        bill.setStatus(RentBillStatus.PAID);
        bill.setPaymentMethod(method);
        bill.setPaidAt(clock.now());
        billRepository.save(bill);
    }

    private static void requireStatus(RentBill bill, RentBillStatus expected) {
        if (bill.getStatus() != expected) {
            throw new BadRequestException(switch (bill.getStatus()) {
                case PAID -> "Hoa don nay da duoc thanh toan";
                case CANCELLED -> "Hoa don nay da bi huy";
                default -> "Hoa don nay khong o trang thai phu hop";
            });
        }
    }

    /** Terms may match or undercut the listing, never exceed what it advertised. */
    private static void checkNotAbovePublished(RoomListing listing, CreateTenancyRequest r) {
        notAbove(r.getMonthlyRent(), listing.getPrice(), "Tien phong");
        notAbove(r.getElectricityPrice(), listing.getElectricityPrice(), "Gia dien");
        if (listing.getWaterPrice() != null) {
            WaterPriceUnit published = listing.getWaterPriceUnit() == null ? WaterPriceUnit.PER_M3 : listing.getWaterPriceUnit();
            if (r.getWaterPriceUnit() != published) {
                throw new BadRequestException("Cach tinh tien nuoc phai giong tin dang ("
                        + (published == WaterPriceUnit.PER_M3 ? "theo m3" : "theo nguoi") + ")");
            }
            notAbove(r.getWaterPrice(), listing.getWaterPrice(), "Gia nuoc");
        }
        notAbove(r.getInternetFee(), listing.getInternetFee(), "Phi internet");
        notAbove(r.getServiceFee(), listing.getServiceFee(), "Phi dich vu");
        notAbove(r.getParkingFee(), listing.getParkingFee(), "Phi gui xe");
    }

    private static void notAbove(BigDecimal value, BigDecimal published, String what) {
        if (published != null && value.compareTo(published) > 0) {
            throw new BadRequestException(what + " khong duoc cao hon gia da cong bo trong tin ("
                    + Formats.money(published) + ")");
        }
    }

    private Tenancy ownedTenancy(String landlordEmail, Long tenancyId) {
        Tenancy tenancy = tenancyRepository.findById(tenancyId)
                .orElseThrow(() -> new ResourceNotFoundException(TENANCY_NOT_FOUND));
        if (!tenancy.getLandlord().getEmail().equals(landlordEmail)) {
            throw new ForbiddenException("Ban khong co quyen thao tac tren phong nay");
        }
        return tenancy;
    }

    private RentBill lockedBillOfTenant(String tenantEmail, Long billId) {
        RentBill bill = billRepository.findByIdForUpdate(billId).orElseThrow(() -> new ResourceNotFoundException(BILL_NOT_FOUND));
        if (!bill.getTenancy().getTenant().getEmail().equals(tenantEmail)) {
            throw new ForbiddenException("Ban khong phai nguoi thue cua hoa don nay");
        }
        return bill;
    }

    private RentBill lockedBillOfLandlord(String landlordEmail, Long billId) {
        RentBill bill = billRepository.findByIdForUpdate(billId).orElseThrow(() -> new ResourceNotFoundException(BILL_NOT_FOUND));
        if (!bill.getTenancy().getLandlord().getEmail().equals(landlordEmail)) {
            throw new ForbiddenException("Ban khong co quyen thao tac tren hoa don nay");
        }
        return bill;
    }

    private User findUser(String email) {
        return userRepository.findByEmail(email).orElseThrow(() -> new ResourceNotFoundException("Khong tim thay nguoi dung"));
    }

    private static BankAccountResponse bankOf(User user) {
        return BankAccountResponse.builder()
                .bankBin(user.getBankBin())
                .bankAccountNumber(user.getBankAccountNumber())
                .bankAccountName(user.getBankAccountName())
                .build();
    }

    static String plainUpper(String name) {
        String noMarks = Normalizer.normalize(name.trim(), Normalizer.Form.NFD).replaceAll("\\p{M}+", "");
        return noMarks.replace('đ', 'd').replace('Đ', 'D').replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    static String quoted(String text) {
        return "“" + text + "”";
    }

    /** "2026-11" -> "tháng 11/2026". */
    static String periodText(String period) {
        YearMonth ym = YearMonth.parse(period);
        return "tháng " + ym.getMonthValue() + "/" + ym.getYear();
    }

    static String waterPriceText(BigDecimal price, WaterPriceUnit unit) {
        return Formats.money(price) + (unit == WaterPriceUnit.PER_PERSON ? "/người/tháng" : "/m³");
    }

    /** The bill's lines for emails, in the order they appear on the bill. */
    static List<String> billLines(RentBill bill) {
        List<String> lines = new ArrayList<>();
        lines.add("Phòng: " + quoted(bill.getTenancy().getRoomLabel()));
        lines.add("Tiền phòng: " + Formats.money(bill.getRent()));
        lines.add("Điện: " + bill.getElectricityUsage() + " kWh" + readings(bill.getElectricityFrom(), bill.getElectricityTo())
                + " × " + Formats.money(bill.getElectricityPrice()) + " = " + Formats.money(bill.getElectricityAmount()));
        if (bill.getWaterPriceUnit() == WaterPriceUnit.PER_M3) {
            lines.add("Nước: " + bill.getWaterUsage() + " m³" + readings(bill.getWaterFrom(), bill.getWaterTo())
                    + " × " + Formats.money(bill.getWaterPrice()) + " = " + Formats.money(bill.getWaterAmount()));
        } else {
            lines.add("Nước: " + bill.getOccupants() + " người × " + Formats.money(bill.getWaterPrice()) + " = "
                    + Formats.money(bill.getWaterAmount()));
        }
        if (bill.getInternetFee().signum() > 0) {
            lines.add("Internet: " + Formats.money(bill.getInternetFee()));
        }
        if (bill.getServiceFee().signum() > 0) {
            lines.add("Phí dịch vụ: " + Formats.money(bill.getServiceFee()));
        }
        if (bill.getParkingAmount().signum() > 0) {
            lines.add("Gửi xe: " + Formats.money(bill.getParkingAmount()));
        }
        if (bill.getExtraAmount() != null) {
            lines.add(bill.getExtraLabel() + ": " + Formats.money(bill.getExtraAmount()));
        }
        lines.add("Tổng cộng: " + Formats.money(bill.getTotal()));
        lines.add("Hạn thanh toán: " + DATE.format(bill.getDueDate()));
        return lines;
    }

    private static String readings(Integer from, Integer to) {
        return from == null || to == null ? "" : " (" + from + " → " + to + ")";
    }

    private static List<String> receiptLines(RentBill bill) {
        String method = switch (bill.getPaymentMethod()) {
            case WALLET -> "Ví RoomieVibe";
            case CASH -> "Tiền mặt";
            case BANK_TRANSFER -> "Chuyển khoản ngân hàng";
        };
        return List.of("Phòng: " + quoted(bill.getTenancy().getRoomLabel()), "Kỳ: " + periodText(bill.getPeriod()),
                "Số tiền: " + Formats.money(bill.getTotal()), "Hình thức: " + method,
                "Thời gian: " + Formats.dateTime(bill.getPaidAt()));
    }

    private TenancyResponse toResponse(Tenancy t, List<RentBill> bills) {
        List<RentBill> sorted = bills.stream()
                .sorted((a, b) -> b.getPeriod().compareTo(a.getPeriod()) != 0
                        ? b.getPeriod().compareTo(a.getPeriod()) : Long.compare(b.getId(), a.getId()))
                .toList();
        RentBill last = sorted.stream().filter(b -> b.getStatus() != RentBillStatus.CANCELLED).findFirst().orElse(null);
        RoomListing listing = t.getListing();
        return TenancyResponse.builder()
                .id(t.getId())
                .listingId(listing == null ? null : listing.getId())
                .roomLabel(t.getRoomLabel())
                .address(listing == null ? null
                        : String.join(", ", java.util.stream.Stream.of(listing.getAddress(), listing.getWard(), listing.getCity())
                                .filter(s -> s != null && !s.isBlank()).toList()))
                .landlordId(t.getLandlord().getId())
                .landlordName(t.getLandlord().getFullName())
                .tenantId(t.getTenant().getId())
                .tenantName(t.getTenant().getFullName())
                .monthlyRent(t.getMonthlyRent())
                .electricityPrice(t.getElectricityPrice())
                .waterPrice(t.getWaterPrice())
                .waterPriceUnit(t.getWaterPriceUnit())
                .internetFee(t.getInternetFee())
                .serviceFee(t.getServiceFee())
                .parkingFee(t.getParkingFee())
                .occupants(t.getOccupants())
                .vehicles(t.getVehicles())
                .billingDay(t.getBillingDay())
                .paymentDueDays(t.getPaymentDueDays())
                .startDate(t.getStartDate())
                .status(t.getStatus())
                .nextElectricityFrom(last != null ? last.getElectricityTo() : t.getElectricityStartReading())
                .nextWaterFrom(t.getWaterPriceUnit() != WaterPriceUnit.PER_M3 ? null
                        : last != null ? last.getWaterTo() : t.getWaterStartReading())
                .billablePeriods(billablePeriods(t, last))
                .bills(sorted.stream().map(this::toResponse).toList())
                .build();
    }

    /** Same rule as issueBill: after the last bill (or from the move-in month), up to this month. */
    private List<String> billablePeriods(Tenancy t, RentBill last) {
        if (t.getStatus() != TenancyStatus.ACTIVE) {
            return List.of();
        }
        YearMonth current = clock.currentMonth();
        YearMonth first = last != null ? YearMonth.parse(last.getPeriod()).plusMonths(1) : YearMonth.from(t.getStartDate());
        if (first.isBefore(current.minusMonths(MAX_BILLABLE_MONTHS - 1))) {
            first = current.minusMonths(MAX_BILLABLE_MONTHS - 1);
        }
        List<String> periods = new ArrayList<>();
        for (YearMonth p = first; !p.isAfter(current); p = p.plusMonths(1)) {
            periods.add(p.toString());
        }
        return periods;
    }

    private RentBillResponse toResponse(RentBill b) {
        Tenancy t = b.getTenancy();
        User landlord = t.getLandlord();
        boolean open = b.getStatus() == RentBillStatus.UNPAID || b.getStatus() == RentBillStatus.TRANSFER_REPORTED;
        boolean hasBank = landlord.getBankAccountNumber() != null && landlord.getBankBin() != null;
        return RentBillResponse.builder()
                .id(b.getId())
                .tenancyId(t.getId())
                .listingId(t.getListing() == null ? null : t.getListing().getId())
                .roomLabel(t.getRoomLabel())
                .landlordId(landlord.getId())
                .landlordName(landlord.getFullName())
                .tenantId(t.getTenant().getId())
                .tenantName(t.getTenant().getFullName())
                .period(b.getPeriod())
                .rent(b.getRent())
                .electricityPrice(b.getElectricityPrice())
                .electricityFrom(b.getElectricityFrom())
                .electricityTo(b.getElectricityTo())
                .electricityUsage(b.getElectricityUsage())
                .electricityAmount(b.getElectricityAmount())
                .waterPrice(b.getWaterPrice())
                .waterPriceUnit(b.getWaterPriceUnit())
                .waterFrom(b.getWaterFrom())
                .waterTo(b.getWaterTo())
                .waterUsage(b.getWaterUsage())
                .waterAmount(b.getWaterAmount())
                .internetFee(b.getInternetFee())
                .serviceFee(b.getServiceFee())
                .parkingAmount(b.getParkingAmount())
                .occupants(b.getOccupants())
                .extraLabel(b.getExtraLabel())
                .extraAmount(b.getExtraAmount())
                .total(b.getTotal())
                .note(b.getNote())
                .status(b.getStatus())
                .overdue(open && b.getDueDate().isBefore(clock.today()))
                .paymentMethod(b.getPaymentMethod())
                .issuedAt(b.getIssuedAt())
                .dueDate(b.getDueDate())
                .transferReportedAt(b.getTransferReportedAt())
                .paidAt(b.getPaidAt())
                .transferContent(open && hasBank ? b.transferContent() : null)
                .landlordBank(open && hasBank ? bankOf(landlord) : null)
                .build();
    }
}
