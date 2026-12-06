package com.example.project.service;

import java.util.List;

import com.example.project.dto.response.ChatMessageResponse;
import com.example.project.dto.response.DepositBookingResponse;

public interface DepositService {

    ChatMessageResponse pay(String email, Long depositId);

    ChatMessageResponse cancel(String email, Long depositId);

    ChatMessageResponse complete(String email, Long depositId);

    ChatMessageResponse dispute(String email, Long depositId, String reason);

    List<DepositBookingResponse> listDisputed();

    /** Disputes an admin already decided, newest decision first. */
    List<DepositBookingResponse> listResolvedDisputes();

    /** The chat behind a disputed (or already decided) deposit, for the admin to read as evidence. */
    List<ChatMessageResponse> disputeConversation(Long depositId);

    ChatMessageResponse resolveDispute(Long depositId, boolean releaseToLandlord, String note);
}
