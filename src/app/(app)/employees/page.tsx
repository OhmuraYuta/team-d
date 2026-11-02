/** 社員を選ぶ前の右ペイン（PCの2ペイン表示時のみ見える）。 */
export default function EmployeesPage() {
  return (
    <div className="flex min-h-[340px] items-center justify-center rounded-lg border border-dashed border-input text-sm text-muted-foreground xl:flex-1">
      左の一覧から社員を選択してください
    </div>
  );
}
