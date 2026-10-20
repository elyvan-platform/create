import { Link, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";
import { auth } from "../auth/index.ts";

export default function SignUp(): ReactNode {
	const router = useRouter();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [verify, setVerify] = useState(false);

	async function submit(): Promise<void> {
		setPending(true);
		setError(null);
		try {
			if ((await auth.signUp(name, email, password)) === "verify-email") {
				setVerify(true);
				return;
			}
			router.replace("/account");
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	if (verify) {
		return (
			<View style={styles.container}>
				<Text>Check your inbox: open the link we sent to verify your email address.</Text>
				<Link href="/sign-in">Then sign in</Link>
			</View>
		);
	}
	return (
		<View style={styles.container}>
			<Text style={styles.title}>Sign up</Text>
			<TextInput
				style={styles.input}
				placeholder="Name"
				autoComplete="name"
				value={name}
				onChangeText={setName}
			/>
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
				autoComplete="new-password"
				secureTextEntry
				value={password}
				onChangeText={setPassword}
			/>
			{error === null ? null : <Text style={styles.error}>{error}</Text>}
			<Button title="Sign up" onPress={submit} disabled={pending} />
			<Link href="/sign-in">Already have an account? Sign in</Link>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: "center", gap: 12, padding: 24 },
	title: { fontSize: 24, fontWeight: "600" },
	input: { borderWidth: 1, borderColor: "#999", borderRadius: 6, padding: 10 },
	error: { color: "#b00020" },
});
