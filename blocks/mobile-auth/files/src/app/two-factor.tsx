import { Link, useRouter } from "expo-router";
import { type ReactNode, useState } from "react";
import { Button, StyleSheet, Text, TextInput, View } from "react-native";
import { auth } from "../auth/index.ts";

export default function TwoFactor(): ReactNode {
	const router = useRouter();
	const [kind, setKind] = useState<"totp" | "backup">("totp");
	const [code, setCode] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(): Promise<void> {
		setPending(true);
		setError(null);
		try {
			await auth.verifySecondFactor(code.trim(), kind);
			router.replace("/account");
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : String(failure));
			setPending(false);
		}
	}

	return (
		<View style={styles.container}>
			<Text style={styles.title}>Two-factor authentication</Text>
			<TextInput
				style={styles.input}
				placeholder={kind === "totp" ? "Code from your authenticator app" : "Backup code"}
				autoCapitalize="none"
				autoComplete="one-time-code"
				keyboardType={kind === "totp" ? "number-pad" : "default"}
				value={code}
				onChangeText={setCode}
			/>
			{error === null ? null : <Text style={styles.error}>{error}</Text>}
			<Button title="Verify" onPress={submit} disabled={pending} />
			<Button
				title={kind === "totp" ? "Use a backup code instead" : "Use the authenticator app instead"}
				onPress={() => setKind(kind === "totp" ? "backup" : "totp")}
			/>
			<Link href="/sign-in">Back to sign in</Link>
		</View>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, justifyContent: "center", gap: 12, padding: 24 },
	title: { fontSize: 24, fontWeight: "600" },
	input: { borderWidth: 1, borderColor: "#999", borderRadius: 6, padding: 10 },
	error: { color: "#b00020" },
});
