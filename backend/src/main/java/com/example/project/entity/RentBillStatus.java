package com.example.project.entity;

public enum RentBillStatus {
    UNPAID,
    /** The tenant says they paid by bank transfer; waiting for the landlord to see the money arrive. */
    TRANSFER_REPORTED,
    PAID,
    CANCELLED
}
