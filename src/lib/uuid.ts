/** RFC 9562 に準拠した UUIDv7 形式（バージョン 7・variant 8〜b）の正規表現 */
export const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** 値が有効な UUIDv7 文字列であるかを判定する */
export function isUuidV7(value: unknown): value is string {
  return typeof value === "string" && UUID_V7_PATTERN.test(value);
}
