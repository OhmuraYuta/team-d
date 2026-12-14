// APIクライアントのバレルエクスポート。
// 画面側からは `import { searchEmployees, login } from "@/lib/api"` で利用できる。
export { USE_MOCK, API_BASE, ApiError } from "./client";
export { login, logout, getMe, changeMyPassword } from "./auth";
export { searchEmployees, getEmployee, updateMyProfile } from "./employees";
export { getLatestMessages, sendMessage } from "./messages";
export {
  getDepartments,
  getLocations,
  getPositions,
  getSkills,
  getCredentials,
  getExperiences,
  getProjects,
  getMasterItems,
  getSeats,
} from "./masters";
export {
  getAdminEmployee,
  getAdminEmployees,
  unlockUser,
  changeUserPassword,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  getMaxFailedAttempts,
  updateMaxFailedAttempts,
  createSeat,
  updateSeat,
  deleteSeat,
  createMasterItem,
  updateMasterItem,
  deleteMasterItem,
} from "./admin";
