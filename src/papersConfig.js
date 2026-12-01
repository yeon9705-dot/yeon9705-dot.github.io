// 논문 레이더 설정. 분야가 바뀌면 이 파일만 고쳐요.

// 분야 필터 2종 (다중 선택). 제목·키워드·한줄요약·저널 글자에서 자동으로 분류해요.
// - words: 이 정규식이 글자에 있으면 해당
// - ghz: [하한, 상한) GHz. 글자 속 「28 GHz」, 「900 MHz」, 「0.3 THz」 같은 숫자가 이 범위면 해당
export const FIELD_FILTERS = [
  {
    key: 'band',
    label: '주파수 대역',
    options: [
      { label: 'RF·UHF (<1 GHz)', ghz: [0, 1], words: /\b(rf|uhf|vhf|rfid)\b/i },
      { label: 'Microwave (1–8 GHz)', ghz: [1, 8], words: /microwave|마이크로파|\b[slc]-?band\b/i },
      { label: 'X (8–12 GHz)', ghz: [8, 12], words: /\bx-?band\b|x\s?대역/i },
      { label: 'Ku·K·Ka (12–30 GHz)', ghz: [12, 30], words: /\b(ku|ka|k)-?band\b/i },
      { label: 'mmWave (30–100 GHz)', ghz: [30, 100], words: /mm-?wave|millimet(er|re)|밀리미터파|\b[wve]-?band\b/i },
      { label: 'Sub-THz (100–300 GHz)', ghz: [100, 300], words: /sub-?thz|sub-?terahertz|\b[dg]-?band\b/i },
      { label: 'THz', ghz: [300, 10000], words: /(?<!sub-?)\b(thz|terahertz)\b|테라헤르츠/i },
      { label: 'Optical', ghz: [10000, Infinity], words: /optic(al|s)|photonic|infrared|visible light|\b\d+(\.\d+)?\s?nm\b|광학|레이저|laser/i },
    ],
  },
  {
    key: 'method',
    label: '해석 기법',
    options: [
      { label: 'MoM/IE', words: /\bmom\b|method of moments|integral equation|\b[ecm]fie\b|모멘트법|적분\s?방정식/i },
      { label: 'FDTD', words: /fdtd|finite[- ]difference time/i },
      { label: 'FEM', words: /\bfem\b|finite[- ]element|유한\s?요소/i },
      { label: 'MNT/Floquet', words: /\bmnt\b|modal network|mode[- ]matching|floquet|플로케/i },
      { label: 'GSTC', words: /\bgstc\b|generali[sz]ed sheet transition/i },
      { label: '등가회로', words: /equivalent circuit|circuit model|등가\s?회로/i },
      { label: 'CMA', words: /\bcma\b|characteristic mode/i },
      { label: 'DDA', words: /\bdda\b|discrete dipole/i },
      { label: 'RCWA', words: /\brcwa\b|rigorous coupled[- ]wave/i },
      { label: 'Coupled-Mode', words: /coupled[- ]mode|\bcmt\b|결합\s?모드/i },
      { label: 'Inverse Design', words: /inverse design|topology optimi[sz]ation|역설계/i },
      { label: 'ML/DL', words: /machine learning|deep learning|neural network|\b(ml|dl|cnn|gnn)\b|transformer|딥러닝|머신러닝|신경망/i },
    ],
  },
]

// 「중요」 필터 기준: 숫자면 이 값 이상(5점 만점 가정), 별(★)이면 이 개수 이상, 글자면 아래 단어
export const IMPORTANT = {
  minNumber: 4,
  minStars: 3,
  words: /^(상|높음|매우\s?높음|중요|매우\s?중요|high|very\s?high|important|y|yes|o|true|✓|✔)$/i,
}

// 방문자에게 보여 주는 열. 키워드·중요도·읽음상태·코멘트는 관리자만 봐요.
export const PUBLIC_FIELDS = ['date', 'title', 'authors', 'venue', 'year', 'summary', 'link']
