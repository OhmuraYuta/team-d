import { Role } from "./auth";

export interface EmployeeProjectInput {
  projectId: string;
  startDate?: string | null;
  endDate?: string | null;
}

export interface EmployeeCreateInput {
  loginId: string;
  password: string;
  lastName: string;
  firstName: string;
  email: string;
  role?: Role;
  departmentId?: string | null;
  locationId?: string | null;
  positionId?: string | null;
  seatId?: string | null;
  photo?: File;
  photoUrl?: string | null;
  selfPR?: string | null;
  hobbyInfo?: string | null;
  skills?: string[];
  credentials?: string[];
  experiences?: string[];
  projects?: EmployeeProjectInput[];
}

export interface EmployeeCreateResponse {
  success: boolean;
  id: string;
  message: string;
}
