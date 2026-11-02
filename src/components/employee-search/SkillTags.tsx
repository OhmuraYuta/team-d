/** スキルタグ。4件以上は「…」で省略（Figma準拠） */
export function SkillTags({ skills }: { skills?: string[] }) {
  const list = skills ?? [];
  if (list.length === 0) return <span className="text-xs">-</span>;
  const shown = list.slice(0, 3);
  return (
    <span className="flex flex-wrap items-center gap-2.5">
      {shown.map((s) => (
        <span
          key={s}
          className="rounded-[5px] bg-skill-bg px-2.5 py-1.5 text-xs font-bold text-skill-text"
        >
          {s}
        </span>
      ))}
      {list.length > shown.length && <span className="text-xs text-muted-foreground">…</span>}
    </span>
  );
}
