/**
 * 產生翻譯函式，用法是 L`有 ${n} 句`。程式裡直接寫中文，切到其他語言時用中文原句去查對照表；
 * 查不到就顯示中文，不會出現空白或代號。
 */
export const translator = (table) => (parts, ...values) => {
  const key = parts.reduce((text, part, i) => `${text}{${i - 1}}${part}`);
  return (table()?.[key] ?? key).replace(/\{(\d+)\}/g, (_, i) => values[i]);
};
