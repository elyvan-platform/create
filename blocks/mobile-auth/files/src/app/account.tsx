import { Link, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, Button, StyleSheet, Text, View } from "react-native";
import { auth, useAuth } from "../auth/index.ts";

export default function Account(): ReactNode {
	const router = useRouter();
	const state = useAuth();
	const [error, setError] = useState<string | null>(null);

	async function signOut(): Promise<void> {
		setError(null);
		try {
			await auth.signOut();
			router.replace("/sign-in");
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
		}
	}

	return (
		<View style={styles.container}>
			{state.status === "loading" ? <ActivityIndicator /> : null}
			{state.status === "error" ? (
				<>
					<Text style={styles.error}>{state.error.message}</Text>
					<Button title="Try again" onPress={() => auth.restore()} />
				</>
			) : null}
			{state.status === "signed-out" ? <Link href="/sign-in">Sign in</Link> : null}
			{state.status === "signed-in" ? (
				<>
					<Text style={styles.title}>{state.identity.name}</Text>
					<Text>{state.identity.email}</Text>
					{error === null ? null : <Text style={styles.error}>{error}</Text>}
					<Button title="Sign out" onPress={signOut} />
				</>
			) : null}
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: "center", gap: 12, padding: 24 },
	title: { fontSize: 24, fontWeight: "600" },
	error: { color: "#b00020" },
});
