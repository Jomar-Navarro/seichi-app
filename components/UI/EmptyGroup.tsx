import Button from "./Button";

/**
 * Lo stato vuoto della v2 (§8): il gruppo di pietra in cui starebbero le righe,
 * con una frase, al massimo una seconda che dice cosa ci andrà, e il secondario
 * compatto.
 *
 * ⚠️ Solo per dati che non ci sono. Una lettura fallita è `LoadError
 * variant="group"` (#124): qui l'invito porterebbe a duplicare ciò che esiste.
 */
interface EmptyGroupProps {
	title: string;
	description?: string;
	actionLabel: string;
	onAction: () => void;
	className?: string;
}

export default function EmptyGroup({ title, description, actionLabel, onAction, className = "" }: EmptyGroupProps) {
	return (
		<div className={`surface-stone rounded-card flex flex-col items-center gap-4 px-6 py-8 text-center ${className}`}>
			<div className="flex flex-col gap-1">
				<p className="text-body font-medium">{title}</p>
				{description && <p className="text-note text-muted">{description}</p>}
			</div>
			<Button variant="secondary" size="compact" onClick={onAction}>
				{actionLabel}
			</Button>
		</div>
	);
}
