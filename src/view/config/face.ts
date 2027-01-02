/**
 * A face drawn by the person themselves stands where the address of a photograph could: `Person.avatar` is either a file
 * or this one short word, `face:` and a sign for every part. What the signs mean: guest/awatar/recipe.ts. The database
 * checks the same pattern (supabase/migrations/0075_awatar.sql), a test compares the two.
 */
export const FACE = 'face:';
export const FACE_PATTERN = /^face:[0-9a-z]{17,40}$/;
export const isFace = (value: unknown): value is string => typeof value === 'string' && FACE_PATTERN.test(value);
