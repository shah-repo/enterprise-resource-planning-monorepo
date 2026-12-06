import { apiService } from './apiInterceptor';

const LEAVES_ENDPOINT = '/hr/leaves';

const leaveService = {
  applyLeave: async (leaveData) => {
    try {
      return await apiService.post(LEAVES_ENDPOINT, leaveData);
    } catch (error) {
      console.error('Error applying for leave:', error);
      throw error;
    }
  },

  getMyLeaves: async () => {
    try {
      return await apiService.get(`${LEAVES_ENDPOINT}/my`);
    } catch (error) {
      console.error('Error fetching my leave requests:', error);
      throw error;
    }
  },

  cancelLeave: async (id) => {
    try {
      return await apiService.put(`${LEAVES_ENDPOINT}/${id}/cancel`, {});
    } catch (error) {
      console.error(`Error cancelling leave request ${id}:`, error);
      throw error;
    }
  },

  getAllLeaves: async (status) => {
    try {
      const query = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
      return await apiService.get(`${LEAVES_ENDPOINT}${query}`);
    } catch (error) {
      console.error('Error fetching all leave requests:', error);
      throw error;
    }
  },

  approveLeave: async (id, adminRemark = '') => {
    try {
      return await apiService.put(`${LEAVES_ENDPOINT}/${id}/approve`, {
        adminRemark: adminRemark || undefined,
      });
    } catch (error) {
      console.error(`Error approving leave request ${id}:`, error);
      throw error;
    }
  },

  rejectLeave: async (id, adminRemark = '') => {
    try {
      return await apiService.put(`${LEAVES_ENDPOINT}/${id}/reject`, {
        adminRemark: adminRemark || undefined,
      });
    } catch (error) {
      console.error(`Error rejecting leave request ${id}:`, error);
      throw error;
    }
  },
};

export default leaveService;
