/** Only show an "or" divider when there is another visible way to sign in. */
export function authMethodVisibility(providerCount: number, guestAvailable: boolean) {
  const showProviders = providerCount > 0;
  return { showProviders, showEmailDivider: showProviders || guestAvailable };
}
