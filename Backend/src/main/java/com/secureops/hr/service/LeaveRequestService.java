package com.secureops.hr.service;

import com.secureops.entity.User;
import com.secureops.exception.BadRequestException;
import com.secureops.exception.UnauthorizedException;
import com.secureops.hr.dto.LeaveRequestDTO;
import com.secureops.hr.entity.Employee;
import com.secureops.hr.entity.EmployeeStatus;
import com.secureops.hr.entity.LeaveRequest;
import com.secureops.hr.exception.ResourceNotFoundException;
import com.secureops.hr.repository.EmployeeRepository;
import com.secureops.hr.repository.LeaveRequestRepository;
import com.secureops.repository.UserRepository;
import com.secureops.service.EmailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class LeaveRequestService {

    private static final Logger logger = LoggerFactory.getLogger(LeaveRequestService.class);

    private final LeaveRequestRepository leaveRequestRepository;
    private final UserRepository userRepository;
    private final EmployeeRepository employeeRepository;
    private final EmailService emailService;

    public LeaveRequestService(
            LeaveRequestRepository leaveRequestRepository,
            UserRepository userRepository,
            EmployeeRepository employeeRepository,
            EmailService emailService) {
        this.leaveRequestRepository = leaveRequestRepository;
        this.userRepository = userRepository;
        this.employeeRepository = employeeRepository;
        this.emailService = emailService;
    }

    @Transactional
    public LeaveRequestDTO applyLeave(LeaveRequestDTO dto) {
        User currentUser = getCurrentAuthenticatedUser();
        validateLeaveRequest(dto);

        LeaveRequest leaveRequest = new LeaveRequest();
        leaveRequest.setUser(currentUser);
        leaveRequest.setLeaveType(dto.getLeaveType());
        leaveRequest.setStartDate(dto.getStartDate());
        leaveRequest.setEndDate(dto.getEndDate());
        leaveRequest.setReason(dto.getReason().trim());
        leaveRequest.setStatus(LeaveRequest.LeaveStatus.PENDING);

        LeaveRequest saved = leaveRequestRepository.save(leaveRequest);
        logger.info("Leave request created - id: {}, userId: {}, type: {}",
                saved.getId(), currentUser.getId(), saved.getLeaveType());
        return mapToDto(saved);
    }

    @Transactional(readOnly = true)
    public List<LeaveRequestDTO> getMyLeaveRequests() {
        User currentUser = getCurrentAuthenticatedUser();
        return leaveRequestRepository.findByUserIdOrderByCreatedAtDesc(currentUser.getId())
                .stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    @Transactional
    public LeaveRequestDTO cancelMyLeaveRequest(Long id) {
        User currentUser = getCurrentAuthenticatedUser();
        LeaveRequest leaveRequest = leaveRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Leave request not found with id: " + id));

        if (!leaveRequest.getUser().getId().equals(currentUser.getId())) {
            throw new UnauthorizedException("You can only cancel your own leave requests");
        }

        if (leaveRequest.getStatus() != LeaveRequest.LeaveStatus.PENDING) {
            throw new BadRequestException("Only pending leave requests can be cancelled");
        }

        leaveRequest.setStatus(LeaveRequest.LeaveStatus.CANCELLED);
        LeaveRequest updated = leaveRequestRepository.save(leaveRequest);
        logger.info("Leave request cancelled - id: {}, userId: {}", updated.getId(), currentUser.getId());
        return mapToDto(updated);
    }

    @Transactional(readOnly = true)
    public List<LeaveRequestDTO> getAllLeaveRequests(String statusFilter) {
        List<LeaveRequest> requests;
        if (statusFilter != null && !statusFilter.trim().isEmpty() && !"ALL".equalsIgnoreCase(statusFilter.trim())) {
            try {
                LeaveRequest.LeaveStatus status = LeaveRequest.LeaveStatus.valueOf(statusFilter.trim().toUpperCase());
                requests = leaveRequestRepository.findByStatusOrderByCreatedAtDesc(status);
            } catch (IllegalArgumentException e) {
                throw new BadRequestException("Invalid leave status filter: " + statusFilter);
            }
        } else {
            requests = leaveRequestRepository.findAllByOrderByCreatedAtDesc();
        }
        return requests.stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    @Transactional
    public LeaveRequestDTO approveLeaveRequest(Long id, String adminRemark) {
        return reviewLeaveRequest(id, LeaveRequest.LeaveStatus.APPROVED, adminRemark);
    }

    @Transactional
    public LeaveRequestDTO rejectLeaveRequest(Long id, String adminRemark) {
        return reviewLeaveRequest(id, LeaveRequest.LeaveStatus.REJECTED, adminRemark);
    }

    private LeaveRequestDTO reviewLeaveRequest(Long id, LeaveRequest.LeaveStatus decision, String adminRemark) {
        User adminUser = getCurrentAuthenticatedUser();
        LeaveRequest leaveRequest = leaveRequestRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Leave request not found with id: " + id));

        if (leaveRequest.getStatus() != LeaveRequest.LeaveStatus.PENDING) {
            throw new BadRequestException("Only pending leave requests can be " + decision.name().toLowerCase());
        }

        leaveRequest.setStatus(decision);
        leaveRequest.setAdminRemark(adminRemark != null && !adminRemark.trim().isEmpty() ? adminRemark.trim() : null);
        leaveRequest.setReviewedBy(adminUser);
        leaveRequest.setReviewedAt(LocalDateTime.now());

        LeaveRequest updated = leaveRequestRepository.save(leaveRequest);

        if (decision == LeaveRequest.LeaveStatus.APPROVED && isActiveToday(leaveRequest)) {
            updateLinkedEmployeeStatusToOnLeave(leaveRequest.getUser());
        }

        sendLeaveDecisionEmailSafely(updated);

        logger.info("Leave request {} - id: {}, reviewedBy: {}",
                decision, updated.getId(), adminUser.getId());
        return mapToDto(updated);
    }

    @Transactional
    public void syncEmployeeLeaveStatusesForToday() {
        LocalDate today = LocalDate.now();
        List<LeaveRequest> activeToday = leaveRequestRepository
                .findByStatusAndStartDateLessThanEqualAndEndDateGreaterThanEqual(
                        LeaveRequest.LeaveStatus.APPROVED, today, today);
        List<LeaveRequest> endedLeaves = leaveRequestRepository
                .findByStatusAndEndDateBefore(LeaveRequest.LeaveStatus.APPROVED, today);

        Set<Long> onLeaveUserIds = new HashSet<>();
        Set<String> onLeaveEmails = new HashSet<>();
        Set<String> onLeaveFullNames = new HashSet<>();
        collectUserIdentifiers(activeToday, onLeaveUserIds, onLeaveEmails, onLeaveFullNames);

        Set<Long> endedUserIds = new HashSet<>();
        Set<String> endedEmails = new HashSet<>();
        Set<String> endedFullNames = new HashSet<>();
        collectUserIdentifiers(endedLeaves, endedUserIds, endedEmails, endedFullNames);

        List<Employee> employees = employeeRepository.findAll();
        for (Employee employee : employees) {
            if (employee.getStatus() == EmployeeStatus.TERMINATED) {
                continue;
            }
            boolean isOnLeaveToday = matchesEmployee(employee, onLeaveUserIds, onLeaveEmails, onLeaveFullNames);
            if (isOnLeaveToday && employee.getStatus() != EmployeeStatus.ON_LEAVE) {
                employee.setStatus(EmployeeStatus.ON_LEAVE);
                employeeRepository.save(employee);
            } else if (!isOnLeaveToday
                    && employee.getStatus() == EmployeeStatus.ON_LEAVE
                    && matchesEmployee(employee, endedUserIds, endedEmails, endedFullNames)) {
                employee.setStatus(EmployeeStatus.ACTIVE);
                employeeRepository.save(employee);
            }
        }
    }

    private void collectUserIdentifiers(
            List<LeaveRequest> leaves,
            Set<Long> userIds,
            Set<String> emails,
            Set<String> fullNames) {
        for (LeaveRequest lr : leaves) {
            if (lr.getUser() != null) {
                if (lr.getUser().getId() != null) {
                    userIds.add(lr.getUser().getId());
                }
                if (lr.getUser().getEmail() != null && !lr.getUser().getEmail().isBlank()) {
                    emails.add(lr.getUser().getEmail().trim().toLowerCase());
                }
                String normalizedName = normalizeName(lr.getUser().getFullName());
                if (!normalizedName.isEmpty()) {
                    fullNames.add(normalizedName);
                }
            }
        }
    }

    private boolean isActiveToday(LeaveRequest leaveRequest) {
        LocalDate today = LocalDate.now();
        return leaveRequest.getStartDate() != null
                && leaveRequest.getEndDate() != null
                && !today.isBefore(leaveRequest.getStartDate())
                && !today.isAfter(leaveRequest.getEndDate());
    }

    private boolean matchesEmployee(
            Employee employee,
            Set<Long> userIds,
            Set<String> emails,
            Set<String> fullNames) {
        if (employee.getUser() != null && employee.getUser().getId() != null
                && userIds.contains(employee.getUser().getId())) {
            return true;
        }
        if (employee.getEmail() != null && !employee.getEmail().isBlank()
                && emails.contains(employee.getEmail().trim().toLowerCase())) {
            return true;
        }
        String employeeFullName = normalizeName(employee.getFullName());
        return !employeeFullName.isEmpty() && fullNames.contains(employeeFullName);
    }

    private String normalizeName(String name) {
        if (name == null) {
            return "";
        }
        return name.trim().replaceAll("\\s+", " ").toLowerCase();
    }

    private void updateLinkedEmployeeStatusToOnLeave(User user) {
        Optional<Employee> employeeOpt = employeeRepository.findByUserId(user.getId());
        if (employeeOpt.isEmpty() && user.getEmail() != null) {
            Employee byEmail = employeeRepository.findByEmail(user.getEmail());
            employeeOpt = Optional.ofNullable(byEmail);
        }
        if (employeeOpt.isEmpty()) {
            String normalizedUserName = normalizeName(user.getFullName());
            if (!normalizedUserName.isEmpty()) {
                employeeOpt = employeeRepository.findAll().stream()
                        .filter(e -> normalizedUserName.equals(normalizeName(e.getFullName())))
                        .findFirst();
            }
        }

        if (employeeOpt.isPresent()) {
            Employee employee = employeeOpt.get();
            if (employee.getStatus() != EmployeeStatus.TERMINATED) {
                employee.setStatus(EmployeeStatus.ON_LEAVE);
                employeeRepository.save(employee);
                logger.info("Updated employee status to ON_LEAVE - employeeId: {}, userId: {}",
                        employee.getId(), user.getId());
            }
        } else {
            logger.debug("No linked HR employee record found for userId: {}; skipping employee status update",
                    user.getId());
        }
    }

    private void sendLeaveDecisionEmailSafely(LeaveRequest leaveRequest) {
        try {
            User employee = leaveRequest.getUser();
            if (employee != null && employee.getEmail() != null && !employee.getEmail().isBlank()) {
                emailService.sendLeaveStatusEmail(
                        employee.getEmail(),
                        employee.getFullName(),
                        leaveRequest.getLeaveType().name(),
                        leaveRequest.getStartDate(),
                        leaveRequest.getEndDate(),
                        leaveRequest.getStatus().name(),
                        leaveRequest.getAdminRemark());
            }
        } catch (Exception e) {
            logger.error("Failed to send leave status email for leaveRequestId: {}: {}",
                    leaveRequest.getId(), e.getMessage());
        }
    }

    private void validateLeaveRequest(LeaveRequestDTO dto) {
        if (dto.getLeaveType() == null) {
            throw new BadRequestException("Leave type is required");
        }
        if (dto.getStartDate() == null || dto.getEndDate() == null) {
            throw new BadRequestException("Start date and end date are required");
        }
        if (dto.getEndDate().isBefore(dto.getStartDate())) {
            throw new BadRequestException("End date cannot be before start date");
        }
        if (dto.getReason() == null || dto.getReason().trim().isEmpty()) {
            throw new BadRequestException("Reason is required");
        }
        if (dto.getReason().trim().length() > 1000) {
            throw new BadRequestException("Reason must not exceed 1000 characters");
        }
    }

    private User getCurrentAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getName())) {
            throw new UnauthorizedException("User is not authenticated");
        }
        String email = authentication.getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResourceNotFoundException("Authenticated user not found"));
    }

    private LeaveRequestDTO mapToDto(LeaveRequest entity) {
        LeaveRequestDTO dto = new LeaveRequestDTO();
        dto.setId(entity.getId());
        if (entity.getUser() != null) {
            dto.setUserId(entity.getUser().getId());
            dto.setEmployeeName(entity.getUser().getFullName());
            dto.setEmployeeEmail(entity.getUser().getEmail());
        }
        dto.setLeaveType(entity.getLeaveType());
        dto.setStartDate(entity.getStartDate());
        dto.setEndDate(entity.getEndDate());
        if (entity.getStartDate() != null && entity.getEndDate() != null) {
            dto.setTotalDays(ChronoUnit.DAYS.between(entity.getStartDate(), entity.getEndDate()) + 1);
        }
        dto.setReason(entity.getReason());
        dto.setStatus(entity.getStatus());
        dto.setAdminRemark(entity.getAdminRemark());
        if (entity.getReviewedBy() != null) {
            dto.setReviewedByName(entity.getReviewedBy().getFullName());
        }
        dto.setReviewedAt(entity.getReviewedAt());
        dto.setCreatedAt(entity.getCreatedAt());
        dto.setUpdatedAt(entity.getUpdatedAt());
        return dto;
    }
}
