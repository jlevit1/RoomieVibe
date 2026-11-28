package com.example.project.exception;

import lombok.Getter;

/** Correct password, but the account's email address has not been confirmed yet (HTTP 403, code EMAIL_NOT_VERIFIED). */
@Getter
public class EmailNotVerifiedException extends RuntimeException {

    private final String email;

    public EmailNotVerifiedException(String email) {
        super("Bạn cần xác nhận email trước khi đăng nhập. Chúng tôi đã gửi mã xác nhận tới " + email + ".");
        this.email = email;
    }
}
