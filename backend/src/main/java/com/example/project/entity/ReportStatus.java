package com.example.project.entity;

public enum ReportStatus {
    OPEN,
    /** An admin took the listing down because of it. */
    ACTION_TAKEN,
    /** An admin looked and found nothing wrong. */
    DISMISSED
}
