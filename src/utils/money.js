// 0.01 gacha yarim-yuqoriga yaxlitlash (backend bilan bir xil).
// toPrecision(15) float qoldig'ini olib tashlaydi: 617283.4999999999 -> 617283.5
export const round2 = (x) => Math.round(Number(((Number(x) || 0) * 100).toPrecision(15))) / 100
