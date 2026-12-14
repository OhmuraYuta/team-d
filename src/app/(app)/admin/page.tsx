import { MasterManagementSection } from "./_components/MasterManagementSection";
import { SecuritySettingsSection } from "./_components/SecuritySettingsSection";

/**
 * 管理者画面（AI_SPECIFICATION.md 5.5）。
 */
export default function AdminPage() {
  return (
    <>
      <SecuritySettingsSection />
      <MasterManagementSection />
    </>
  );
}
