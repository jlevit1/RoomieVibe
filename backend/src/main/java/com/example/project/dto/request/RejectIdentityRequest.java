package com.example.project.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class RejectIdentityRequest {

    @NotBlank(message = "Vui lòng nhập lý do từ chối")
    @Size(max = 255, message = "Lý do tối đa 255 ký tự")
    private String reason;
}
