import { Slot } from "@radix-ui/react-slot";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./button.module.css";
import { cn } from "./cn.ts";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	readonly variant?: "primary" | "secondary" | "ghost";
	readonly size?: "sm" | "md" | "lg";
	/** Renders the single child element (e.g. a link) with the button's styles. */
	readonly asChild?: boolean;
};

export function Button({
	variant = "primary",
	size = "md",
	asChild = false,
	className,
	type,
	...props
}: ButtonProps): ReactNode {
	const classes = cn(styles.button, styles[variant], styles[size], className);
	if (asChild) {
		return <Slot className={classes} {...props} />;
	}
	return <button type={type ?? "button"} className={classes} {...props} />;
}
