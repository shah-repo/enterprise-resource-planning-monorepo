package com.secureops.hr.repository;

import com.secureops.hr.entity.LeaveRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface LeaveRequestRepository extends JpaRepository<LeaveRequest, Long> {
    List<LeaveRequest> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<LeaveRequest> findAllByOrderByCreatedAtDesc();
    List<LeaveRequest> findByStatusOrderByCreatedAtDesc(LeaveRequest.LeaveStatus status);
    long countByStatus(LeaveRequest.LeaveStatus status);
    List<LeaveRequest> findByStatusAndStartDateLessThanEqualAndEndDateGreaterThanEqual(
            LeaveRequest.LeaveStatus status, LocalDate startDate, LocalDate endDate);
    List<LeaveRequest> findByStatusAndEndDateBefore(LeaveRequest.LeaveStatus status, LocalDate date);
}
