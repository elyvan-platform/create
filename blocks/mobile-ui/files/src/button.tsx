import type { ReactNode } from "react";
import { Pressable, type PressableProps, StyleSheet, Text } from "react-native";

export type ButtonProps = Omit<PressableProps, "children" | "style"> & {
	readonly title: string;
	readonly variant?: "primary" | "secondary";
};

export function Button({ title, variant = "primary", disabled, ...props }: ButtonProps): ReactNode {
	return (
		<Pressable
			accessibilityRole="button"
			disabled={disabled}
			style={({ pressed }) => [
				styles.button,
				variant === "primary" ? styles.primary : styles.secondary,
				pressed && styles.pressed,
				disabled === true && styles.disabled,
			]}
			{...props}
		>
			<Text
				style={[styles.label, variant === "primary" ? styles.primaryLabel : styles.secondaryLabel]}
			>
				{title}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	button: {
		minHeight: 44,
		paddingHorizontal: 16,
		borderRadius: 8,
		borderWidth: 1,
		alignItems: "center",
		justifyContent: "center",
	},
	primary: {
		backgroundColor: "#111",
		borderColor: "#111",
	},
	secondary: {
		backgroundColor: "#fff",
		borderColor: "#ccc",
	},
	pressed: {
		opacity: 0.8,
	},
	disabled: {
		opacity: 0.5,
	},
	label: {
		fontSize: 16,
		fontWeight: "600",
	},
	primaryLabel: {
		color: "#fff",
	},
	secondaryLabel: {
		color: "#111",
	},
});
