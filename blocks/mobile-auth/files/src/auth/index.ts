import { useEffect, useSyncExternalStore } from "react";
import { loadEnv } from "../env/load.ts";
import { publicEnv } from "../env/public.ts";
import { secureStorage } from "./secure-storage.ts";
import { type AuthSession, createAuthSession, type SessionState } from "./session.ts";

export { AuthError, type SessionState } from "./session.ts";

/** The app's session; screens read it with `useAuth()`, other code calls it directly. */
export const auth: AuthSession = createAuthSession({
	baseUrl: loadEnv(publicEnv).EXPO_PUBLIC_API_URL,
	storage: secureStorage,
});

let restored = false;

/** The current session state; the first call restores the stored session, unless one started. */
export function useAuth(): SessionState {
	useEffect(() => {
		if (!restored && auth.getState().status === "loading") {
			auth.restore();
		}
		restored = true;
	}, []);
	return useSyncExternalStore(auth.subscribe, auth.getState);
}
