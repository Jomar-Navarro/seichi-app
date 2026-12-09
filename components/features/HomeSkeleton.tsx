/**
 * Lo scheletro della home (Fase 30b, tavola 9 del canvas): le stesse forme
 * della pagina vera, blocchi pieni nel tono della pietra, **senza luccichio**.
 * Il respiro di prima era movimento senza un gesto sotto numeri che stanno per
 * arrivare (v2 §12); fermo, lo scheletro dice «qui verrà questo» e basta.
 *
 * ⚠️ Il Suspense della home è chiavato sul conto: questo scheletro ricompare a
 * OGNI cambio di conto, non solo a freddo. Ogni forma che diverge dalla pagina
 * vera è un salto che si vede molte volte al giorno, e per questo le misure
 * sono quelle della pagina: intestazione, chip, vetro, i due gruppi e la
 * lista, nelle due disposizioni (telefono, e computer da `lg:`/`xl:`).
 *
 * `data-skeleton`: il collaudo lo riconosce da qui (`movimento.spec.ts`).
 */

// I blocchi: pieni, nel tono del binario. Un nome solo per non ripeterlo.
const BLOCK = "bg-track";

export default function HomeSkeleton() {
	return (
		<div
			data-skeleton="home"
			aria-hidden="true"
			className="flex flex-col px-5 pt-7 pb-35 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full"
		>
			{/* Intestazione: avatar, saluto e nome; coach e notifiche; sotto, il chip. */}
			<div className="grid grid-cols-[1fr_auto] items-center gap-y-4 lg:flex lg:gap-5">
				<div className="flex items-center gap-3">
					<span className={`w-11 h-11 rounded-full ${BLOCK} lg:hidden`} />
					<span className="flex flex-col gap-1.5">
						<span className={`w-18 h-3 rounded-full ${BLOCK}`} />
						<span className={`w-30 h-4 rounded-full ${BLOCK} lg:w-44 lg:h-7`} />
					</span>
				</div>
				<span className={`hidden lg:block w-31 h-9 rounded-full ${BLOCK}`} />
				<div className="flex gap-2 row-start-1 col-start-2 lg:ml-auto">
					<span className={`w-11 h-11 rounded-full ${BLOCK}`} />
					<span className={`w-11 h-11 rounded-full ${BLOCK}`} />
				</div>
				<span className={`w-31 h-9 rounded-full ${BLOCK} row-start-2 col-span-2 lg:hidden`} />
			</div>

			{/* Il vetro: saldo, linea, flusso e le sue tre parti; affiancati dal computer. */}
			<div className="mt-6 lg:mt-7 surface-glass rounded-glass p-5 flex flex-col gap-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.25fr)_44px] lg:gap-10 lg:px-8 lg:py-7">
				<div className="flex flex-col gap-2.5">
					<span className={`w-38 h-3 rounded-full ${BLOCK}`} />
					<span className={`w-50 h-9 rounded-inner ${BLOCK}`} />
				</div>
				<span className="h-px my-3.5 bg-line lg:h-auto lg:my-0" />
				<div className="flex flex-col gap-2.5">
					<span className={`w-30 h-3 rounded-full ${BLOCK}`} />
					<span className={`w-42 h-7 rounded-inner ${BLOCK}`} />
					<span className="mt-2 grid grid-cols-3 gap-2">
						<span className={`h-9 rounded-inner ${BLOCK}`} />
						<span className={`h-9 rounded-inner ${BLOCK}`} />
						<span className={`h-9 rounded-inner ${BLOCK}`} />
					</span>
				</div>
			</div>

			<div className="mt-8 flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-x-5 xl:items-start">
				{/* Messi da parte e Analisi. */}
				<div className="flex flex-col gap-3 xl:col-start-2 xl:row-start-1">
					<span className={`w-35 h-4 my-1 rounded-full ${BLOCK}`} />
					<div className="h-35 rounded-card surface-stone" />
					<div className="h-44 rounded-card surface-stone" />
				</div>

				{/* Movimenti recenti: tre righe nel foglio unico. */}
				<div className="flex flex-col gap-3 xl:col-start-1 xl:row-start-1">
					<span className={`w-42 h-4 my-1 rounded-full ${BLOCK}`} />
					<div className="rounded-card surface-stone px-5 py-3 flex flex-col">
						{[0, 1, 2].map((i) => (
							<div key={i} className="flex items-center gap-3.5 py-3">
								<span className={`w-5.5 h-5.5 rounded-full ${BLOCK}`} />
								<span className="flex-1 flex flex-col gap-1.5">
									<span className={`w-28 h-3.5 rounded-full ${BLOCK}`} />
									{i < 2 && <span className={`w-38 h-3 rounded-full ${BLOCK}`} />}
								</span>
								<span className={`w-16 h-3.5 rounded-full ${BLOCK}`} />
							</div>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
