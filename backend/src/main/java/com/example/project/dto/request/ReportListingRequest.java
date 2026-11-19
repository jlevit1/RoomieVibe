package com.example.project.dto.request;

import com.example.project.entity.ReportReason;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class ReportListingRequest {

    @NotNull(message = "Vui long chon ly do bao cao")
    private ReportReason reason;

    @Size(max = 1000, message = "Mo ta toi da 1000 ky tu")
    private String details;
}
