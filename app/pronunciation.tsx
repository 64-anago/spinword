import { stressedSpellingSyllable } from "@/lib/pronunciation";

/**
 * 発音記号を表示する。保存されているIPA（ˈ・ˌ）の値はそのままにして、
 * アクセント記号だけを、直後の文字の上に持ち上げて表示する（辞書と同じ位置）。
 */
export function Pronunciation({ value }: { value: string }) {
  return (
    <span className="ipa" lang="en">
      {Array.from(value).map((char, index) =>
        char === "ˈ" || char === "ˌ"
          ? <span className="stress-mark" key={index}>{char}</span>
          : char
      )}
    </span>
  );
}

/**
 * 見出し語（綴り）を表示する。発音記号から推定した第一強勢の音節に下線を引く。
 * 推定できない場合（発音記号が未登録、1音節語等）は通常通りの文字列をそのまま表示する。
 */
export function SpellingWithStress({ spelling, pronunciation }: { spelling: string; pronunciation?: string }) {
  const stressed = stressedSpellingSyllable(spelling, pronunciation);
  if (!stressed) return <>{spelling}</>;
  return (
    <>
      {spelling.slice(0, stressed.start)}
      <span className="stress-syllable">{stressed.text}</span>
      {spelling.slice(stressed.end)}
    </>
  );
}
