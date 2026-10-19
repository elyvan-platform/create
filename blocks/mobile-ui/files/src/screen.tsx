import type { ReactNode } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export type ScreenProps = {
	readonly children: ReactNode;
	/** Scrolls when the content is taller than the screen. */
	readonly scroll?: boolean;
};

/** A screen that respects the device's safe areas. */
export function Screen({ children, scroll = false }: ScreenProps): ReactNode {
	return (
		<SafeAreaView style={styles.safeArea}>
			{scroll ? (
				<ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
			) : (
				children
			)}
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	safeArea: {
		flex: 1,
	},
	content: {
		padding: 16,
		gap: 12,
	},
});
