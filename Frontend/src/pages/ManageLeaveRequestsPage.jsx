import React, { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  RefreshCw,
  CalendarOff,
  X,
} from "lucide-react";
import leaveService from "../services/leaveService";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import LoadingSpinner from "../Components/Common/LoadingSpinner";

const LEAVE_TYPE_LABELS = {
  ANNUAL: "Annual Leave",
  SICK: "Sick Leave",
  PERSONAL: "Personal Leave",
  UNPAID: "Unpaid Leave",
};

const getStatusBadgeClasses = (status) => {
  switch (String(status || "").toUpperCase()) {
    case "APPROVED":
      return "bg-green-100 text-green-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    case "CANCELLED":
      return "bg-gray-100 text-gray-800";
    case "PENDING":
    default:
      return "bg-yellow-100 text-yellow-800";
  }
};

const formatStatusLabel = (status) => {
  switch (String(status || "").toUpperCase()) {
    case "APPROVED":
      return "Approved";
    case "REJECTED":
      return "Rejected";
    case "CANCELLED":
      return "Cancelled";
    case "PENDING":
    default:
      return "Pending";
  }
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return "-";
  const date = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

export default function ManageLeaveRequestsPage() {
  const { user } = useAuth();
  const { showSuccessToast, showErrorToast } = useToast();

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const [actionModal, setActionModal] = useState({
    isOpen: false,
    action: null, // "APPROVE" | "REJECT"
    leave: null,
    adminRemark: "",
    submitting: false,
  });

  const fetchAllLeaves = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await leaveService.getAllLeaves();
      setLeaves(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error fetching leave requests:", err);
      setError("Failed to load leave requests. Please try again.");
      showErrorToast("Failed to load leave requests");
    } finally {
      setLoading(false);
    }
  }, [showErrorToast]);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      fetchAllLeaves();
    }
  }, [user, fetchAllLeaves]);

  if (user?.role !== "ADMIN") {
    return (
      <div className="min-h-screen bg-gray-100 p-6 flex flex-col items-center justify-center">
        <div className="bg-white p-8 rounded-lg shadow-md max-w-md w-full">
          <div className="text-red-600 text-center text-4xl mb-4">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-16 w-16 mx-auto"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-2">
            Access Denied
          </h2>
          <p className="text-gray-600 text-center mb-6">
            You don't have permission to access this page.
          </p>
          <Link
            to="/"
            className="block w-full text-center bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-2 px-4 rounded-lg transition-colors"
          >
            Return to Home
          </Link>
        </div>
      </div>
    );
  }

  const openActionModal = (leave, action) => {
    setActionModal({
      isOpen: true,
      action,
      leave,
      adminRemark: "",
      submitting: false,
    });
  };

  const closeActionModal = () => {
    setActionModal({
      isOpen: false,
      action: null,
      leave: null,
      adminRemark: "",
      submitting: false,
    });
  };

  const handleConfirmAction = async () => {
    if (!actionModal.leave || !actionModal.action) return;

    setActionModal((prev) => ({ ...prev, submitting: true }));
    try {
      const { leave, action, adminRemark } = actionModal;
      const updated =
        action === "APPROVE"
          ? await leaveService.approveLeave(leave.id, adminRemark)
          : await leaveService.rejectLeave(leave.id, adminRemark);

      setLeaves((prev) =>
        prev.map((item) => (item.id === leave.id ? updated : item))
      );

      showSuccessToast(
        action === "APPROVE"
          ? `Leave request approved for ${leave.employeeName || "employee"}`
          : `Leave request rejected for ${leave.employeeName || "employee"}`
      );
      closeActionModal();
    } catch (err) {
      console.error("Error updating leave request:", err);
      const message =
        err?.response?.data?.message ||
        "Failed to process leave request. Please try again.";
      showErrorToast(message);
      setActionModal((prev) => ({ ...prev, submitting: false }));
    }
  };

  const filteredLeaves = leaves.filter((leave) => {
    const query = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !query ||
      (leave.employeeName || "").toLowerCase().includes(query) ||
      (leave.employeeEmail || "").toLowerCase().includes(query) ||
      (leave.reason || "").toLowerCase().includes(query);

    const matchesStatus =
      statusFilter === "ALL" || leave.status === statusFilter;

    const matchesType =
      typeFilter === "ALL" || leave.leaveType === typeFilter;

    return matchesSearch && matchesStatus && matchesType;
  });

  const pendingCount = leaves.filter((l) => l.status === "PENDING").length;
  const approvedCount = leaves.filter((l) => l.status === "APPROVED").length;
  const rejectedCount = leaves.filter((l) => l.status === "REJECTED").length;

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center">
              <Link to="/Employee">
                <button
                  type="button"
                  className="p-2 rounded-full hover:bg-gray-100 mr-2 transition-colors"
                  title="Back to Human Resources"
                >
                  <ArrowLeft className="h-5 w-5 text-gray-600" />
                </button>
              </Link>
              <h1 className="text-lg font-bold text-gray-800">
                Manage Leave Requests
              </h1>
            </div>

            <button
              type="button"
              onClick={fetchAllLeaves}
              disabled={loading}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 py-2 px-4 rounded-lg flex items-center text-sm font-medium transition-colors"
            >
              <RefreshCw
                size={16}
                className={`mr-2 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 flex-1">
        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow-sm p-5">
            <p className="text-sm text-gray-500">Total Requests</p>
            <p className="text-2xl font-semibold text-gray-800 mt-1">
              {leaves.length}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-5 border-l-4 border-yellow-400">
            <p className="text-sm text-gray-500">Pending</p>
            <p className="text-2xl font-semibold text-yellow-700 mt-1">
              {pendingCount}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-5 border-l-4 border-green-500">
            <p className="text-sm text-gray-500">Approved</p>
            <p className="text-2xl font-semibold text-green-700 mt-1">
              {approvedCount}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow-sm p-5 border-l-4 border-red-500">
            <p className="text-sm text-gray-500">Rejected</p>
            <p className="text-2xl font-semibold text-red-700 mt-1">
              {rejectedCount}
            </p>
          </div>
        </div>

        {/* Filters and Table */}
        <div className="bg-white rounded-lg shadow-sm p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div className="w-full md:w-72">
              <label
                htmlFor="leave-search"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Search Requests
              </label>
              <div className="relative">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                />
                <input
                  id="leave-search"
                  type="text"
                  placeholder="Search by employee, email, or reason..."
                  className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4">
              <div className="min-w-[180px]">
                <label
                  htmlFor="leave-status-filter"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Filter by Status
                </label>
                <div className="relative">
                  <Filter
                    size={16}
                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  />
                  <select
                    id="leave-status-filter"
                    className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">All Statuses</option>
                    <option value="PENDING">Pending</option>
                    <option value="APPROVED">Approved</option>
                    <option value="REJECTED">Rejected</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
              </div>

              <div className="min-w-[180px]">
                <label
                  htmlFor="leave-type-filter"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Filter by Type
                </label>
                <div className="relative">
                  <Filter
                    size={16}
                    className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                  />
                  <select
                    id="leave-type-filter"
                    className="pl-9 pr-4 py-2 border border-gray-200 rounded-lg w-full text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                  >
                    <option value="ALL">All Types</option>
                    <option value="ANNUAL">Annual Leave</option>
                    <option value="SICK">Sick Leave</option>
                    <option value="PERSONAL">Personal Leave</option>
                    <option value="UNPAID">Unpaid Leave</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-4 bg-red-50 border-l-4 border-red-500 text-red-700 rounded-md">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex justify-center">
              <LoadingSpinner size="medium" text="Loading leave requests..." />
            </div>
          ) : filteredLeaves.length === 0 ? (
            <div className="text-center py-12">
              <CalendarOff size={44} className="mx-auto text-gray-300 mb-3" />
              <p className="text-gray-600 font-medium">
                No leave requests found
              </p>
              <p className="text-sm text-gray-400 mt-1">
                {searchTerm || statusFilter !== "ALL" || typeFilter !== "ALL"
                  ? "Try adjusting your search or filter criteria."
                  : "Employee leave applications will appear here."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Employee
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Leave Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Dates &amp; Duration
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Reason
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredLeaves.map((leave) => (
                    <tr key={leave.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900">
                          {leave.employeeName || "Unknown"}
                        </div>
                        <div className="text-xs text-gray-500">
                          {leave.employeeEmail || ""}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                        {LEAVE_TYPE_LABELS[leave.leaveType] || leave.leaveType}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-gray-900">
                          {formatDisplayDate(leave.startDate)} –{" "}
                          {formatDisplayDate(leave.endDate)}
                        </div>
                        {leave.totalDays && (
                          <div className="text-xs text-gray-500">
                            {leave.totalDays}{" "}
                            {leave.totalDays === 1 ? "day" : "days"}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4 max-w-xs">
                        <p className="text-sm text-gray-700 break-words">
                          {leave.reason}
                        </p>
                        {leave.adminRemark && (
                          <p className="text-xs text-gray-500 mt-1 italic">
                            Remark: {leave.adminRemark}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusBadgeClasses(
                            leave.status
                          )}`}
                        >
                          {formatStatusLabel(leave.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        {leave.status === "PENDING" ? (
                          <div className="flex items-center space-x-2">
                            <button
                              type="button"
                              onClick={() => openActionModal(leave, "APPROVE")}
                              className="inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium bg-green-600 hover:bg-green-700 text-white transition-colors"
                            >
                              <CheckCircle size={14} className="mr-1" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => openActionModal(leave, "REJECT")}
                              className="inline-flex items-center px-3 py-1.5 rounded-md text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
                            >
                              <XCircle size={14} className="mr-1" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">
                            {leave.reviewedByName
                              ? `Reviewed by ${leave.reviewedByName}`
                              : "No actions"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Approve / Reject Modal */}
      {actionModal.isOpen && actionModal.leave && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-800">
                {actionModal.action === "APPROVE"
                  ? "Approve Leave Request"
                  : "Reject Leave Request"}
              </h3>
              <button
                type="button"
                onClick={closeActionModal}
                disabled={actionModal.submitting}
                className="p-1 text-gray-400 hover:text-gray-600 rounded"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mb-4 p-3 bg-gray-50 rounded-md text-sm text-gray-700 space-y-1">
              <p>
                <span className="font-medium">Employee:</span>{" "}
                {actionModal.leave.employeeName}
              </p>
              <p>
                <span className="font-medium">Type:</span>{" "}
                {LEAVE_TYPE_LABELS[actionModal.leave.leaveType] ||
                  actionModal.leave.leaveType}
              </p>
              <p>
                <span className="font-medium">Dates:</span>{" "}
                {formatDisplayDate(actionModal.leave.startDate)} –{" "}
                {formatDisplayDate(actionModal.leave.endDate)}
              </p>
            </div>

            {actionModal.action === "APPROVE" && (
              <p className="text-xs text-gray-500 mb-4">
                Approving this request will notify the employee by email and
                automatically mark them On Leave in HR during the approved leave
                dates.
              </p>
            )}

            {actionModal.action === "REJECT" && (
              <p className="text-xs text-gray-500 mb-4">
                Rejecting this request will update the status in the employee's
                account and notify them by email.
              </p>
            )}

            <div className="mb-5">
              <label
                htmlFor="admin-remark"
                className="block text-sm font-medium text-gray-700 mb-1"
              >
                Admin Remark (optional)
              </label>
              <textarea
                id="admin-remark"
                rows={3}
                maxLength={1000}
                value={actionModal.adminRemark}
                onChange={(e) =>
                  setActionModal((prev) => ({
                    ...prev,
                    adminRemark: e.target.value,
                  }))
                }
                placeholder="Add an optional note or reason..."
                className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end space-x-2">
              <button
                type="button"
                onClick={closeActionModal}
                disabled={actionModal.submitting}
                className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                disabled={actionModal.submitting}
                className={`px-4 py-2 text-sm font-medium text-white rounded-md transition-colors disabled:opacity-50 ${
                  actionModal.action === "APPROVE"
                    ? "bg-green-600 hover:bg-green-700"
                    : "bg-red-600 hover:bg-red-700"
                }`}
              >
                {actionModal.submitting
                  ? "Processing..."
                  : actionModal.action === "APPROVE"
                  ? "Confirm Approval"
                  : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
