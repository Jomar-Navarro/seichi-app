"use client";

import { useEffect, useRef } from "react";
import type { TripMapStage } from "@/components/UI/trip-map-stage";
import { logClientError } from "@/lib/client-errors";
import type { MapGl } from "@/lib/map-gl";
import { canDrawMap, loadMapGl } from "@/lib/map-gl-loader";
import type { MapLook } from "@/lib/map-style";

/** `failed` si può riprovare, `unsupported` no: il browser non sa disegnarla, e la rete non c'entra. */
export type MapStatus = "waiting" | "ready" | "failed" | "unsupported";

/**
 * Il fondo della mappa, vivo finché c'è la mappa (#320): scarica la libreria, la accende, e dice
 * com'è andata. Con `stage` a `null` non c'è: «Riprova» la toglie e la rimette.
 */
export function useMapGround(
	stage: TripMapStage | null,
	look: MapLook,
	on: { status: (status: MapStatus) => void; extraFailed: () => void; reliefFailed: () => void; reliefCame: () => void },
) {
	const gl = useRef<MapGl | null>(null);
	const latest = useRef({ look, on });
	useEffect(() => {
		const before = latest.current.look;
		latest.current = { look, on };
		if (before !== look) gl.current?.look(look);
	});

	useEffect(() => {
		if (!stage) return;
		let gone = false;
		const say = (status: MapStatus) => latest.current.on.status(status);
		const stop = () => {
			stage.detach();
			gl.current?.remove();
			gl.current = null;
			// Se la libreria si è fermata mentre nasceva, ciò che aveva già appeso resterebbe qui.
			stage.ground.replaceChildren();
		};
		const fail = (error: unknown) => {
			if (gone) return;
			logClientError("[mappa]", error);
			stop();
			say("failed");
		};
		void (async () => {
			if (!canDrawMap()) return say("unsupported");
			try {
				const { createMapGl } = await loadMapGl();
				if (gone) return;
				gl.current = createMapGl(stage.ground, stage.view, latest.current.look, {
					drawn: (camera) => stage.drawnAt(camera),
					ready: () => {
						stage.light();
						say("ready");
					},
					lost: () => stage.dim(),
					grabbed: () => stage.grabbed(),
					settled: () => stage.settled(),
					tapped: () => stage.tapped(),
					failed: (what, error) => {
						if (what === "base") return fail(error);
						logClientError("[mappa]", error);
						if (what === "relief") latest.current.on.reliefFailed();
						else latest.current.on.extraFailed();
					},
					reliefCame: () => latest.current.on.reliefCame(),
				});
				stage.attach(gl.current);
			} catch (error) {
				fail(error);
			}
		})();
		return () => {
			gone = true;
			stop();
		};
	}, [stage]);
}
