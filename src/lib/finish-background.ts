const HEX = /^#[0-9a-f]{6}$/i;

export function finishBackground(finish: {
  accentHex?: string | null;
  secondaryAccentHex?: string | null;
}) {
  const primary = finish.accentHex?.trim() || "";
  const base = HEX.test(primary) ? primary : "#7b5a34";
  const second = finish.secondaryAccentHex?.trim();
  return second && HEX.test(second)
    ? `linear-gradient(135deg, ${base} 50%, ${second} 50%)`
    : base;
}
