// ISO 226:2003 データ構造
interface ISO226Data {
  f: number;   // 周波数 [Hz]
  af: number;  // alpha_f
  Lu: number;  // L_u
  Tf: number;  // T_f
}

// 規格で定められた29点のデータ
const ISO_TABLE: ISO226Data[] = [
  { f: 20, af: 0.532, Lu: -31.6, Tf: 78.5 },
  { f: 25, af: 0.523, Lu: -27.2, Tf: 68.7 },
  { f: 31.5, af: 0.504, Lu: -23.0, Tf: 59.5 },
  { f: 40, af: 0.476, Lu: -19.1, Tf: 51.1 },
  { f: 50, af: 0.437, Lu: -15.9, Tf: 44.0 },
  { f: 63, af: 0.398, Lu: -13.0, Tf: 37.5 },
  { f: 80, af: 0.364, Lu: -10.3, Tf: 31.5 },
  { f: 100, af: 0.335, Lu: -8.1, Tf: 26.5 },
  { f: 125, af: 0.312, Lu: -6.2, Tf: 22.1 },
  { f: 160, af: 0.295, Lu: -4.5, Tf: 17.9 },
  { f: 200, af: 0.282, Lu: -3.1, Tf: 14.4 },
  { f: 250, af: 0.272, Lu: -2.0, Tf: 11.4 },
  { f: 315, af: 0.264, Lu: -1.1, Tf: 8.6 },
  { f: 400, af: 0.259, Lu: -0.4, Tf: 6.2 },
  { f: 500, af: 0.257, Lu: 0.0, Tf: 4.4 },
  { f: 630, af: 0.256, Lu: 0.3, Tf: 3.0 },
  { f: 800, af: 0.255, Lu: 0.5, Tf: 2.2 },
  { f: 1000, af: 0.250, Lu: 0.0, Tf: 2.4 },
  { f: 1250, af: 0.246, Lu: -2.7, Tf: 3.5 },
  { f: 1600, af: 0.244, Lu: -4.1, Tf: 1.7 },
  { f: 2000, af: 0.243, Lu: -1.0, Tf: -1.3 },
  { f: 2500, af: 0.243, Lu: 1.7, Tf: -4.2 },
  { f: 3150, af: 0.243, Lu: 2.5, Tf: -6.0 },
  { f: 4000, af: 0.242, Lu: 1.2, Tf: -5.4 },
  { f: 5000, af: 0.242, Lu: -2.1, Tf: -1.5 },
  { f: 6300, af: 0.245, Lu: -7.1, Tf: 6.0 },
  { f: 8000, af: 0.254, Lu: -11.2, Tf: 12.6 },
  { f: 10000, af: 0.271, Lu: -10.7, Tf: 13.9 },
  { f: 12500, af: 0.301, Lu: -3.1, Tf: 12.3 },
];

/**
 * 2点間での対数線形補間
 */
function interpolate(freq: number, f1: number, f2: number, v1: number, v2: number): number {
  const logF = Math.log10(freq);
  const logF1 = Math.log10(f1);
  const logF2 = Math.log10(f2);
  // 線形補間公式: y = y1 + (x - x1) * (y2 - y1) / (x2 - x1)
  return v1 + (logF - logF1) * (v2 - v1) / (logF2 - logF1);
}

/**
 * 任意の周波数から音圧レベル(dB SPL)を算出
 * @param freq 周波数 [Hz]
 * @param phon ラウドネスレベル [phon]
 * @returns 音圧レベル [dB SPL]
 */
export function getISO226SPL(freq: number, phon: number): number {
  const fullScale = -72.0; // dB SPL基準値
  
  // 範囲外
  if (freq < 20.0 || freq > 12500.0) {
    return 0.0;
  }

  // 適切な周波数区間を探す
  let i = 0;
  while (i < ISO_TABLE.length - 1 && ISO_TABLE[i + 1].f < freq) {
    i++;
  }

  let af: number, Lu: number, Tf: number;

  // 周波数がテーブルの点と完全に一致する場合
  if (ISO_TABLE[i].f === freq) {
    af = ISO_TABLE[i].af;
    Lu = ISO_TABLE[i].Lu;
    Tf = ISO_TABLE[i].Tf;
  } else {
    // 補間計算
    const f1 = ISO_TABLE[i].f;
    const f2 = ISO_TABLE[i + 1].f;
    af = interpolate(freq, f1, f2, ISO_TABLE[i].af, ISO_TABLE[i + 1].af);
    Lu = interpolate(freq, f1, f2, ISO_TABLE[i].Lu, ISO_TABLE[i + 1].Lu);
    Tf = interpolate(freq, f1, f2, ISO_TABLE[i].Tf, ISO_TABLE[i + 1].Tf);
  }

  // 公式に当てはめる
  const A = 4.47e-3 * (Math.pow(10.0, 0.025 * phon) - 1.15) +
            Math.pow(Math.pow(10.0, 0.025 * (Tf - Lu - 94.0)), af);
  const spl = (10.0 / af) * Math.log10(A) + Lu + 94.0;

  return spl + fullScale;
}
