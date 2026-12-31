/** Words on their way to the planner: typed in the search or anywhere else, they stand in its field when it opens. */
let said = '';
export const bringWish = (text: string): void => { said = text.trim(); };
export const takeWish = (): string => {
  const text = said;
  said = '';
  return text;
};
/** Several words, or a sum of money: this is a wish for an evening, not the name of a place. */
export const isWish = (text: string): boolean => text.trim().split(/\s+/).length > 3 || /\d+\s*(zł|zl|pln|€|eur|euro)(?![\p{L}])/iu.test(text);
