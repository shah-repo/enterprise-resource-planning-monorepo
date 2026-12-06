import React, { useState, useEffect, useCallback } from "react";
import { CalendarOff, Plus, X, RefreshCw, Clock, MessageSquare } from "lucide-react";
import leaveService from "../../services/leaveService";
import { useToast } from "../../context/ToastContext";
import LoadingSpinner from "../Common/LoadingSpinner";
import ConfirmDialog from "../Common/ConfirmDialog";

const LEAVE_TYPES = [
  { value: "ANNUAL", label: "Annual Leave" },
  { value: "SICK", label: "Sick Leave" },
  { value: "PERSONAL", label: "Personal Leave" },
  { value: "UNPAID", label: "Unpaid Leave" },
];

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

const formatLeaveTypeLabel = (type) => {
  const found = LEAVE_TYPES.find((item) => item.value === type);
  return found ? found.label : type;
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

const calculateDays = (startDate, endDate) => {
  if (!startDate || !endDate) return null;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return null;
  }
  return Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1;
};

const LeaveSection = ({ sectionRef }) => {
  const { showSuccessToast, showErrorToast } = useToast();

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState({
    isOpen: false,
    leaveId: null,
  });

  const [formData, setFormData] = useState({
    leaveType: "ANNUAL",
    startDate: "",
    endDate: "",
    reason: "",
  });

  const fetchMyLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const data = await leaveService.getMyLeaves();
      setLeaves(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error fetching leave requests:", err);
      showErrorToast("Failed to load leave requests");
      setLeaves([]);
    } finally {
      setLoading(false);
    }
  }, [showErrorToast]);

  useEffect(() => {
    fetchMyLeaves();
  }, [fetchMyLeaves]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (formError) setFormError("");
  };

  const resetForm = () => {
    setFormData({
      leaveType: "ANNUAL",
      startDate: "",
      endDate: "",
      reason: "",
    });
    setFormError("");
  };

  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!formData.startDate || !formData.endDate) {
      setFormError("Please select both a start date and an end date.");
      return;
    }

    if (formData.endDate < formData.startDate) {
      setFormError("End date cannot be earlier than start date.");
      return;
    }

    if (!formData.reason.trim()) {
      setFormError("Please provide a reason for your leave request.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await leaveService.applyLeave({
        leaveType: formData.leaveType,
        startDate: formData.startDate,
        endDate: formData.endDate,
        reason: formData.reason.trim(),
      });
      setLeaves((prev) => [created, ...prev]);
      resetForm();
      setShowForm(false);
      showSuccessToast("Leave request submitted and is now Pending approval");
    } catch (err) {
      console.error("Error submitting leave request:", err);
      const message =
        err?.response?.data?.message ||
        "Failed to submit leave request. Please try again.";
      setFormError(message);
      showErrorToast(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    const leaveId = confirmCancel.leaveId;
    setConfirmCancel({ isOpen: false, leaveId: null });
    if (!leaveId) return;

    setCancellingId(leaveId);
    try {
      const updated = await leaveService.cancelLeave(leaveId);
      setLeaves((prev) =>
        prev.map((item) => (item.id === leaveId ? updated : item))
      );
      showSuccessToast("Leave request cancelled");
    } catch (err) {
      console.error("Error cancelling leave request:", err);
      const message =
        err?.response?.data?.message || "Failed to cancel leave request.";
      showErrorToast(message);
    } finally {
      setCancellingId(null);
    }
  };

  const durationDays = calculateDays(formData.startDate, formData.endDate);

  return (
    <div
      ref={sectionRef}
      id="leave-requests-section"
      className="bg-white rounded-lg shadow-sm p-6 mb-6 hover:shadow-md transition-shadow duration-300"
    >
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <div className="flex items-center">
          <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 mr-3">
            <CalendarOff size={16} />
          </div>
          <div>
            <h2 className="text-xl font-medium text-slate-800">
              Leave Requests
            </h2>
            <p className="text-sm text-slate-500">
              Apply for leave and track approval status
            </p>
          </div>
        </div>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={fetchMyLeaves}
            disabled={loading}
            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
            title="Refresh leave requests"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </button>
          <button
            type="button"
            onClick={() => {
              if (showForm) {
                resetForm();
              }
              setShowForm((prev) => !prev);
            }}
            className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium py-2 px-3 rounded-lg flex items-center transition-colors"
          >
            {showForm ? (
              <>
                <X size={16} className="mr-1" />
                Close Form
              </>
            ) : (
              <>
                <Plus size={16} className="mr-1" />
                Apply Leave
              </>
            )}
          </button>
        </div>
      </div>

      {/* Apply Leave Form */}
      {showForm && (
        <form
          onSubmit={handleApplyLeave}
          className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-4"
        >
          <div className="flex justify-between items-center">
            <h3 className="text-md font-medium text-slate-800">
              New Leave Application
            </h3>
            {durationDays && (
              <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700">
                {durationDays} {durationDays === 1 ? "day" : "days"}
              </span>
            )}
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-md">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="leave-type"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Leave Type
              </label>
              <select
                id="leave-type"
                name="leaveType"
                value={formData.leaveType}
                onChange={handleInputChange}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              >
                {LEAVE_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="leave-start-date"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Start Date
              </label>
              <input
                id="leave-start-date"
                type="date"
                name="startDate"
                value={formData.startDate}
                onChange={handleInputChange}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="leave-end-date"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                End Date
              </label>
              <input
                id="leave-end-date"
                type="date"
                name="endDate"
                value={formData.endDate}
                min={formData.startDate || undefined}
                onChange={handleInputChange}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="leave-reason"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Reason
            </label>
            <textarea
              id="leave-reason"
              name="reason"
              rows={3}
              maxLength={1000}
              value={formData.reason}
              onChange={handleInputChange}
              placeholder="Briefly describe the reason for your leave..."
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>

          <div className="flex justify-end space-x-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2 text-sm text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors"
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 transition-colors disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </button>
          </div>
        </form>
      )}

      {/* Leave Requests List */}
      <div className="space-y-3">
        {loading ? (
          <div className="text-center py-4">
            <LoadingSpinner size="small" text="Loading leave requests..." />
          </div>
        ) : leaves.length === 0 ? (
          <div className="text-center py-8">
            <CalendarOff size={40} className="mx-auto text-slate-300 mb-2" />
            <p className="text-slate-500">No leave requests submitted yet</p>
            {!showForm && (
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="mt-2 inline-block text-indigo-600 hover:text-indigo-800 text-sm transition-colors"
              >
                Apply for leave
              </button>
            )}
          </div>
        ) : (
          leaves.map((leave) => (
            <div
              key={leave.id}
              className="p-4 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors duration-150"
            >
              <div className="flex flex-wrap justify-between items-start gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-slate-800">
                      {formatLeaveTypeLabel(leave.leaveType)}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${getStatusBadgeClasses(
                        leave.status
                      )}`}
                    >
                      {formatStatusLabel(leave.status)}
                    </span>
                  </div>

                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-2 mt-1">
                    <Clock size={14} className="text-slate-400" />
                    <span>
                      {formatDisplayDate(leave.startDate)} –{" "}
                      {formatDisplayDate(leave.endDate)}
                    </span>
                    {leave.totalDays && (
                      <span className="text-xs text-slate-500">
                        ({leave.totalDays}{" "}
                        {leave.totalDays === 1 ? "day" : "days"})
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-600 mt-2">{leave.reason}</p>

                  {leave.adminRemark && (
                    <div className="mt-2 p-2.5 bg-slate-100 rounded-md text-xs text-slate-700 flex items-start gap-2">
                      <MessageSquare
                        size={14}
                        className="text-slate-500 mt-0.5 shrink-0"
                      />
                      <div>
                        <span className="font-medium">Admin Remark: </span>
                        <span>{leave.adminRemark}</span>
                      </div>
                    </div>
                  )}
                </div>

                {leave.status === "PENDING" && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmCancel({ isOpen: true, leaveId: leave.id })
                    }
                    disabled={cancellingId === leave.id}
                    className="text-xs font-medium text-red-600 hover:text-red-800 border border-red-200 hover:bg-red-50 px-3 py-1.5 rounded-md transition-colors disabled:opacity-50"
                  >
                    {cancellingId === leave.id ? "Cancelling..." : "Cancel"}
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmCancel.isOpen}
        title="Cancel Leave Request"
        message="Are you sure you want to cancel this pending leave request?"
        confirmText="Yes, Cancel"
        cancelText="Keep Request"
        type="warning"
        onConfirm={handleConfirmCancel}
        onCancel={() => setConfirmCancel({ isOpen: false, leaveId: null })}
      />
    </div>
  );
};

export default LeaveSection;
