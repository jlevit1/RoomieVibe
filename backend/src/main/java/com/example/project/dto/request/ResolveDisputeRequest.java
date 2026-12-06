package com.example.project.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ResolveDisputeRequest {

    @NotNull(message = "Vui long chon phuong an xu ly")
    private Boolean releaseToLandlord;

    @NotBlank(message = "Vui long ghi ly do xu ly tranh chap")
    @Size(max = 255, message = "Ly do xu ly toi da 255 ky tu")
    private String note;
}
