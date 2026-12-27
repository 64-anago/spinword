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
