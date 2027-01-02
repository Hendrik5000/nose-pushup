export function validCodeRepository(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (value === "" ||
      (/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/.test(value) &&
        !/\/\.{1,2}$/.test(value)))
  );
}
