/** Who ended the session. A person who signs out or deletes the account knows; one signed out by the server has to be told. */
let chosen = false;

export const leave = (): void => {
  chosen = true;
};

/** Asked once per goodbye, and once when somebody comes in: a sign-out that failed must not silence the next real end. */
export function leftByChoice(): boolean {
  const was = chosen;
  chosen = false;
  return was;
}
