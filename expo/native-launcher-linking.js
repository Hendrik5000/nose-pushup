import { Linking } from "react-native";

// Incoming events only: no openURL, sendIntent, permissions or web browser.
export function subscribeLauncherLinks(receiver) {
  let active = true;
  const subscription = Linking.addEventListener("url", ({ url }) => {
    if (active) receiver.warm(url);
  });
  Promise.resolve()
    .then(() => (active ? Linking.getInitialURL() : null))
    .then((url) => {
      if (active) receiver.initial(url);
    })
    .catch(() => {
      if (active) receiver.initial(null);
    });
  return () => {
    active = false;
    subscription.remove();
  };
}
