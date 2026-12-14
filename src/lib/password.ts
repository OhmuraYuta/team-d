export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * 新しいパスワードの共通バリデーション（クライアント・サーバー共通）。
 * 問題がなければ null、エラーがあれば日本語のエラーメッセージを返します。
 */
export function validateNewPassword(rawValue: unknown): string | null {
  if (typeof rawValue !== "string" || rawValue.trim() === "") {
    return "新しいパスワードを入力してください。";
  }
  if (rawValue.length < PASSWORD_MIN_LENGTH) {
    return `新しいパスワードは${PASSWORD_MIN_LENGTH}文字以上で入力してください。`;
  }
  if (rawValue.length > PASSWORD_MAX_LENGTH) {
    return `新しいパスワードは${PASSWORD_MAX_LENGTH}文字以内で入力してください。`;
  }
  return null;
}
