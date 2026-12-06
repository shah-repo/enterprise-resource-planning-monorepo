package com.secureops.hr.controller;

import com.secureops.exception.BadRequestException;
import com.secureops.exception.UnauthorizedException;
import com.secureops.hr.dto.LeaveRequestDTO;
import com.secureops.hr.exception.ResourceNotFoundException;
import com.secureops.hr.service.LeaveRequestService;
import jakarta.validation.Valid;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/hr/leaves")
public class LeaveRequestController {

    private static final Logger logger = LoggerFactory.getLogger(LeaveRequestController.class);

    private final LeaveRequestService leaveRequestService;

    public LeaveRequestController(LeaveRequestService leaveRequestService) {
        this.leaveRequestService = leaveRequestService;
    }

    @PostMapping
    public ResponseEntity<?> applyLeave(@Valid @RequestBody LeaveRequestDTO dto) {
        try {
            LeaveRequestDTO created = leaveRequestService.applyLeave(dto);
            return new ResponseEntity<>(created, HttpStatus.CREATED);
        } catch (BadRequestException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (UnauthorizedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error applying for leave", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to submit leave request"));
        }
    }

    @GetMapping("/my")
    public ResponseEntity<?> getMyLeaves() {
        try {
            List<LeaveRequestDTO> leaves = leaveRequestService.getMyLeaveRequests();
            return ResponseEntity.ok(leaves);
        } catch (UnauthorizedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error retrieving user leave requests", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to load leave requests"));
        }
    }

    @PutMapping("/{id}/cancel")
    public ResponseEntity<?> cancelMyLeave(@PathVariable Long id) {
        try {
            LeaveRequestDTO updated = leaveRequestService.cancelMyLeaveRequest(id);
            return ResponseEntity.ok(updated);
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", e.getMessage()));
        } catch (BadRequestException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (UnauthorizedException e) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error cancelling leave request {}", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to cancel leave request"));
        }
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getAllLeaves(@RequestParam(required = false) String status) {
        try {
            List<LeaveRequestDTO> leaves = leaveRequestService.getAllLeaveRequests(status);
            return ResponseEntity.ok(leaves);
        } catch (BadRequestException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error retrieving all leave requests", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to load leave requests"));
        }
    }

    @PutMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> approveLeave(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> payload) {
        try {
            String adminRemark = payload != null ? payload.get("adminRemark") : null;
            LeaveRequestDTO updated = leaveRequestService.approveLeaveRequest(id, adminRemark);
            return ResponseEntity.ok(updated);
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", e.getMessage()));
        } catch (BadRequestException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error approving leave request {}", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to approve leave request"));
        }
    }

    @PutMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> rejectLeave(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> payload) {
        try {
            String adminRemark = payload != null ? payload.get("adminRemark") : null;
            LeaveRequestDTO updated = leaveRequestService.rejectLeaveRequest(id, adminRemark);
            return ResponseEntity.ok(updated);
        } catch (ResourceNotFoundException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("message", e.getMessage()));
        } catch (BadRequestException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            logger.error("Error rejecting leave request {}", id, e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("message", "Failed to reject leave request"));
        }
    }
}
