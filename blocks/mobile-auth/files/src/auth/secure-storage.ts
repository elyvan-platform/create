import * as SecureStore from "expo-secure-store";
import type { TokenStorage } from "./session.ts";

const key = "auth.session-token";

/** Keeps the session token in the device's keychain (iOS) or keystore (Android). */
export const secureStorage: TokenStorage = {
	get: () => SecureStore.getItemAsync(key),
	set: (token) => SecureStore.setItemAsync(key, token),
	delete: () => SecureStore.deleteItemAsync(key),
};
