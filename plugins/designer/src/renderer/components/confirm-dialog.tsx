// Ported from pmndre/pine @ 097a20a7fb20d004dc1c6c761caf700fa3ecec3f: desktop/src/components/confirm-dialog.tsx
// Copyright (c) 2026 Paul Henschel. MIT License; full notice in LICENSE-PINE at the package root.
// Maestro changes: Base UI AlertDialog Close replaced with the UISDK-based AlertDialogClose wrapper
import type { ComponentProps, ReactNode } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogClose, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

interface ConfirmBodyProps {
	title: ReactNode;
	description?: ReactNode;
	confirmLabel: ReactNode;
	onConfirm?: () => unknown;
	titleClassName?: string;
	confirmAction?: string;
}

function ConfirmContent({ title, description, confirmLabel, onConfirm, titleClassName, confirmAction }: ConfirmBodyProps) {
	return (
		<AlertDialogContent>
			<AlertDialogHeader>
				<AlertDialogTitle className={titleClassName}>{title}</AlertDialogTitle>
				{description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
			</AlertDialogHeader>
			<AlertDialogFooter>
				<AlertDialogCancel>Cancel</AlertDialogCancel>
				{onConfirm ? (
					<AlertDialogClose render={<AlertDialogAction variant="destructive" data-action={confirmAction} />} onClick={() => void onConfirm()}>
						{confirmLabel}
					</AlertDialogClose>
				) : null}
			</AlertDialogFooter>
		</AlertDialogContent>
	);
}

/** Controlled confirmation dialog built on AlertDialog. */
export function ConfirmDialog({ open, onOpenChange, ...body }: ConfirmBodyProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
	return (
		<AlertDialog open={open} onOpenChange={onOpenChange}>
			<ConfirmContent {...body} />
		</AlertDialog>
	);
}

/** Ghost/custom button that opens an AlertDialog confirmation before running `onConfirm`. */
export function ConfirmButton({
	label,
	size = "sm",
	variant = "ghost",
	action,
	className,
	disabled,
	ariaLabel,
	...body
}: ConfirmBodyProps & {
	label: ReactNode;
	size?: ComponentProps<typeof Button>["size"];
	variant?: ComponentProps<typeof Button>["variant"];
	action?: string;
	className?: string;
	disabled?: boolean;
	ariaLabel?: string;
}) {
	return (
		<AlertDialog>
			<AlertDialogTrigger render={<Button variant={variant} size={size} className={className} disabled={disabled} data-action={action} aria-label={ariaLabel} />}>{label}</AlertDialogTrigger>
			<ConfirmContent {...body} />
		</AlertDialog>
	);
}
