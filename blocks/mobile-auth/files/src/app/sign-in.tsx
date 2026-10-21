import { Link, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";
import { auth } from "../auth/index.ts";

export default function SignIn(): ReactNode {
	const router = useRouter();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(): Promise<void> {
		setPending(true);
		setError(null);
		try {
			const result = await auth.signIn(email, password);
			router.replace(result === "two-factor" ? "/two-factor" : "/account");
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	return (
		<View style={styles.container}>
			<Text style={styles.title}>Sign in</Text>
			<TextInput
				style={styles.input}
				placeholder="Email"
				autoCapitalize="none"
				autoComplete="email"
				keyboardType="email-address"
				value={email}
				onChangeText={setEmail}
			/>
			<TextInput
				style={styles.input}
				placeholder="Password"
				autoComplete="current-password"
				secureTextEntry
				value={password}
				onChangeText={setPassword}
			/>
			{error === null ? null : <Text style={styles.error}>{error}</Text>}
			<Button title="Sign in" onPress={submit} disabled={pending} />
			<Link href="/sign-up">No account yet? Sign up</Link>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: "center", gap: 12, padding: 24 },
	title: { fontSize: 24, fontWeight: "600" },
	input: { borderWidth: 1, borderColor: "#999", borderRadius: 6, padding: 10 },
	error: { color: "#b00020" },
});
